import { addPickedObligations, type CompletedObligationSchema } from '@famos/ext-records/contract';
import {
	AGENT_NEVER,
	AiContextSchema,
	assertActiveMembers,
	defineAction,
	defineEvent,
	defineRoute,
	FamosError,
	isFamosError,
	selfOf,
	storedAsWhole,
	type UnitOfWork,
} from '@famos/sdk';
import { compareDates, todayIn } from '@famos/time';
import { z } from 'zod';
import {
	AddedTreatmentSchema,
	AddPetSchema,
	AddTreatmentSchema,
	ChangePetSchema,
	PET_AUDIENCE,
	PET_PRESETS,
	PetFieldsSchema,
	PetIdSchema,
	PetSchema,
	PetTreatmentIdSchema,
	PetTreatmentSchema,
	petChangedPayload,
	petUrl,
	RECORD_KIND,
	TreatmentCompletionSchema,
	UpdatePetSchema,
} from '../contract/index.ts';
import { petsEdit, petsView } from './capabilities.ts';
import { type PetRow, tables, toPet, toTreatment } from './store.ts';

export const petChanged = defineEvent('pets.pet.changed', petChangedPayload, {
	audience: 'pets.view',
});

const memberId = selfOf;

async function load(uow: UnitOfWork, id: string): Promise<PetRow> {
	const row = await tables(uow.db)
		.selectFrom('pets_pets')
		.selectAll()
		.where('id', '=', id)
		.where('archived_at', 'is', null)
		.executeTakeFirst();
	if (!row) throw new FamosError('not_found', 'Pet not found');
	return row;
}

const fieldsOf = (p: z.output<typeof PetFieldsSchema>) => ({
	name: p.name,
	species: p.species,
	breed: p.breed,
	sex: p.sex ?? null,
	birth_date: p.birthDate ?? null,
	chip_number: p.chipNumber || null,
	vet: p.vet,
	member_ids: JSON.stringify([...new Set(p.memberIds)]),
	notes: p.notes || null,
});

export const addPet = defineAction({
	id: 'pets.addPet',
	title: 'Add a pet',
	draftTitle: 'pets:draft_title_add_pet',
	input: AddPetSchema,
	output: PetSchema,
	approval: { unless: petsEdit.id },
	undo: ({ id }) => ({ actionId: 'pets.archivePet', input: { id } }),
	ai: {
		thing: 'pets.pets',
		direct: true,
		description:
			'Add a household pet: its name, species and, when known, breed, sex, birth date, vet and who looks after it. Only for a pet the family has; look at the pets first so none is added twice.',
		guidance:
			'species is dog, cat, bird, rabbit, rodent, fish, reptile or other. memberIds are references of the people who look after it. Leave obligations out.',
	},
	async alreadyThere(ctx, input) {
		const row = await tables(ctx.db)
			.selectFrom('pets_pets')
			.select('id')
			.where('archived_at', 'is', null)
			.where('name', '=', input.name)
			.where('species', '=', input.species)
			.executeTakeFirst();
		return row !== undefined;
	},
	async run(uow, { obligations, ...input }) {
		await assertActiveMembers(uow, input.memberIds, 'memberIds');
		const now = uow.clock.now();
		const row: PetRow = {
			id: uow.ids.next('pet'),
			...fieldsOf(input),
			created_by: memberId(uow.actor),
			created_at: now,
			updated_at: now,
			archived_at: null,
		};
		await tables(uow.db).insertInto('pets_pets').values(row).execute();
		// What usually needs doing, as picked: the repeat and lead time are the person's, the preset only suggests them.
		await addPickedObligations(
			uow,
			{
				id: row.id,
				kind: RECORD_KIND,
				name: row.name,
				url: petUrl(row.id),
				audience: PET_AUDIENCE,
				presets: PET_PRESETS,
			},
			obligations,
		);
		uow.emit(petChanged, { petId: row.id });
		return toPet(row);
	},
});

export const updatePet = defineAction({
	id: 'pets.updatePet',
	target: ({ id }) => ({ table: 'pets_pets', id, liveColumn: 'archived_at' }),
	title: 'Change a pet',
	draftTitle: 'pets:draft_title_update_pet',
	input: UpdatePetSchema,
	// Waiting from when a field left out meant empty (or its default): read that way.
	storedInput: storedAsWhole(PetFieldsSchema, 'pet'),
	output: PetSchema.extend({ before: UpdatePetSchema.shape.pet.optional() }),
	approval: { unless: petsEdit.id },
	undo: ({ id, before }) =>
		before ? { actionId: 'pets.updatePet', input: { id, pet: before } } : null,
	ai: {
		thing: 'pets.pets',
		direct: true,
		agentsOnly: true,
		description:
			'Change a household pet: send every field as it should be afterwards (read the pet first and keep what does not change).',
		guidance:
			'id is the pet’s reference. memberIds are references of the people who look after it.',
	},
	async run(uow, { id, pet }) {
		const row = await load(uow, id);
		const before = toPet(row);
		// Only new people are checked: one removed from the family stays until someone changes it.
		const added = pet.memberIds.filter((m) => !before.memberIds.includes(m));
		await assertActiveMembers(uow, added, 'memberIds');
		const patch = { ...fieldsOf(pet), updated_at: uow.clock.now() };
		await tables(uow.db).updateTable('pets_pets').set(patch).where('id', '=', id).execute();
		// Lists that span records ("Coming up", reminders) show the name.
		if (patch.name !== row.name) {
			await uow.run('records.renameRecord', { recordId: id, name: patch.name, url: petUrl(id) });
		}
		uow.emit(petChanged, { petId: id });
		return {
			...toPet({ ...row, ...patch }),
			before: UpdatePetSchema.shape.pet.parse(before),
		};
	},
});

/**
 * Changes some details of a pet and keeps the rest, for the AI and agents: they send only what
 * changes. Taken back by putting the whole pet as it was.
 */
export const changePet = defineAction({
	id: 'pets.changePet',
	target: ({ id }) => ({ table: 'pets_pets', id, liveColumn: 'archived_at' }),
	title: 'Change some details of a pet',
	draftTitle: 'pets:draft_title_change_pet',
	input: ChangePetSchema,
	output: PetSchema.extend({ before: UpdatePetSchema.shape.pet }),
	approval: { unless: petsEdit.id },
	// The pet by its name on record, whatever the caller called it.
	async subject(ctx, { id }) {
		const row = await tables(ctx.db)
			.selectFrom('pets_pets')
			.select('name')
			.where('id', '=', id)
			.where('archived_at', 'is', null)
			.executeTakeFirst();
		return row?.name ?? null;
	},
	// What the fields it changes hold now, for the card's "old → new".
	async currentValues(ctx, { id, petName: _petName, ...given }) {
		const row = await tables(ctx.db)
			.selectFrom('pets_pets')
			.selectAll()
			.where('id', '=', id)
			.where('archived_at', 'is', null)
			.executeTakeFirst();
		if (!row) return null;
		const now: Record<string, unknown> = toPet(row);
		return Object.fromEntries(
			Object.entries(given)
				.filter(([, v]) => v !== undefined)
				.map(([k]) => [k, now[k] ?? null]),
		);
	},
	undo: ({ id, before }) => ({ actionId: 'pets.updatePet', input: { id, pet: before } }),
	ai: {
		thing: 'pets.pets',
		direct: true,
		description:
			'Change some details of a household pet: its name, breed, birth date, chip number, vet, who looks after it or notes.',
		guidance:
			'id is the pet’s reference; look it up first. Give only the fields that change and leave every other field out: a field left out stays as it is. memberIds are references of the people who look after it, the whole list as it should be. petName is the pet as the person named it.',
	},
	async run(uow, { id, petName: _petName, ...given }) {
		const row = await load(uow, id);
		const before = toPet(row);
		const pet = PetFieldsSchema.parse({
			...before,
			...Object.fromEntries(Object.entries(given).filter(([, v]) => v !== undefined)),
		});
		const added = pet.memberIds.filter((m) => !before.memberIds.includes(m));
		await assertActiveMembers(uow, added, 'memberIds');
		const patch = { ...fieldsOf(pet), updated_at: uow.clock.now() };
		await tables(uow.db).updateTable('pets_pets').set(patch).where('id', '=', id).execute();
		if (patch.name !== row.name) {
			await uow.run('records.renameRecord', { recordId: id, name: patch.name, url: petUrl(id) });
		}
		uow.emit(petChanged, { petId: id });
		return {
			...toPet({ ...row, ...patch }),
			before: UpdatePetSchema.shape.pet.parse(before),
		};
	},
});

/** Hides the pet and its obligations and papers (kept, no more reminders). */
export const archivePet = defineAction({
	id: 'pets.archivePet',
	ai: { agentsOnly: true, thing: 'pets.remove', description: 'Archive a pet' },
	target: ({ id }) => ({ table: 'pets_pets', id, liveColumn: 'archived_at' }),
	title: 'Archive a pet',
	draftTitle: 'pets:draft_title_archive_pet',
	input: z.object({ id: PetIdSchema }),
	output: z.object({ ok: z.literal(true) }),
	approval: { unless: petsEdit.id },
	async run(uow, { id }) {
		await load(uow, id);
		const now = uow.clock.now();
		await tables(uow.db)
			.updateTable('pets_pets')
			.set({ archived_at: now, updated_at: now })
			.where('id', '=', id)
			.execute();
		await uow.run('records.archiveForRecord', { recordId: id });
		uow.emit(petChanged, { petId: id });
		return { ok: true as const };
	},
});

export const addTreatment = defineAction({
	id: 'pets.addTreatment',
	target: ({ petId }) => ({ table: 'pets_pets', id: petId, liveColumn: 'archived_at' }),
	title: 'Add a treatment',
	draftTitle: 'pets:draft_title_add_treatment',
	description:
		'Adds a history entry. With an open duty of the same pet it also marks that duty done on the same day, so its next date moves on.',
	input: AddTreatmentSchema,
	output: AddedTreatmentSchema,
	approval: { unless: petsEdit.id },
	// The pet by its name on record: a form sends only its id.
	async subject(ctx, { petId }) {
		const row = await tables(ctx.db)
			.selectFrom('pets_pets')
			.select('name')
			.where('id', '=', petId)
			.where('archived_at', 'is', null)
			.executeTakeFirst();
		return row?.name ?? null;
	},
	// The completion goes back with the entry, so the duty's next date does not stay moved on.
	undo: ({ id, completion }) => ({
		actionId: 'pets.undoTreatment',
		input: { id, ...(completion && { completion }) },
	}),
	ai: {
		thing: 'pets.treatments',
		direct: true,
		description:
			'Record a treatment given to a household pet from a vet card, a vet receipt or a message: a vaccination, a parasite treatment, a check-up or a medication, with the date and the product. The pet must be one of the household pets.',
		guidance:
			'petId is the pet’s reference from the pets list; look the pet up first, and when it is not there, say so instead. givenOn is the day it was given. kind is vaccination, parasite_internal, parasite_external, checkup, medication or other. product is what was given, batch the lot number, vet the clinic. When an open duty of that pet matches (for example the rabies vaccination), give its reference from the list of duties as obligationId and, when the next one’s date is known, nextDueDate; otherwise leave both out. Do not put amounts of money anywhere. petName is the pet as listed.',
	},
	async alreadyThere(ctx, input) {
		const row = await tables(ctx.db)
			.selectFrom('pets_treatments')
			.select('id')
			.where('pet_id', '=', input.petId)
			.where('given_on', '=', input.givenOn)
			.where('kind', '=', input.kind)
			.where('product', '=', input.product)
			.executeTakeFirst();
		return row !== undefined;
	},
	async run(uow, input) {
		await load(uow, input.petId);
		const { timeZone } = await uow.family.settings();
		if (compareDates(input.givenOn, todayIn(timeZone, uow.clock.now())) > 0)
			throw new FamosError('bad_request', 'A treatment cannot be dated in the future');
		const row = {
			id: uow.ids.next('pet_treatment'),
			pet_id: input.petId,
			kind: input.kind,
			given_on: input.givenOn,
			product: input.product,
			batch: input.batch || null,
			vet: input.vet || null,
			notes: input.notes || null,
			document_id: input.documentId ?? null,
			created_by: memberId(uow.actor),
			created_at: uow.clock.now(),
		};
		await tables(uow.db).insertInto('pets_treatments').values(row).execute();
		let completion: z.infer<typeof TreatmentCompletionSchema> | null = null;
		if (input.obligationId) {
			// In the same transaction: a duty that is not this pet's rolls the whole thing back.
			const done = await uow.run<unknown, z.infer<typeof CompletedObligationSchema>>(
				'records.completeObligation',
				{
					id: input.obligationId,
					doneOn: input.givenOn,
					...(input.nextDueDate && { nextDueDate: input.nextDueDate }),
				},
			);
			if (done.recordId !== input.petId)
				throw new FamosError('bad_request', 'That duty belongs to another record');
			if (done.before) completion = { obligationId: input.obligationId, before: done.before };
		}
		uow.emit(petChanged, { petId: input.petId });
		return { ...toTreatment(row), completion };
	},
});

export const removeTreatment = defineAction({
	id: 'pets.removeTreatment',
	ai: { agentsOnly: true, thing: 'pets.remove', description: 'Remove a treatment' },
	target: ({ id }) => ({ table: 'pets_treatments', id }),
	title: 'Remove a treatment',
	draftTitle: 'pets:draft_title_remove_treatment',
	input: z.object({ id: PetTreatmentIdSchema }),
	output: z.object({ ok: z.literal(true) }),
	approval: { unless: petsEdit.id },
	async run(uow, { id }) {
		const row = await tables(uow.db)
			.selectFrom('pets_treatments')
			.select(['pet_id', 'given_on', 'created_at'])
			.where('id', '=', id)
			.executeTakeFirst();
		if (!row) throw new FamosError('not_found', 'Treatment not found');
		await tables(uow.db).deleteFrom('pets_treatments').where('id', '=', id).execute();
		// A duty this treatment fulfilled is due again, with the date it had.
		await uow.run('records.undoCompletionOf', {
			recordId: row.pet_id,
			doneOn: row.given_on,
			madeAt: row.created_at,
		});
		uow.emit(petChanged, { petId: row.pet_id });
		return { ok: true as const };
	},
});

/**
 * The undo of `pets.addTreatment`: the entry goes, and the duty it completed is open again with
 * the date it had. Taking it back twice changes nothing, and a duty removed since leaves nothing
 * to restore.
 */
export const undoTreatment = defineAction({
	id: 'pets.undoTreatment',
	agent: AGENT_NEVER.undo,
	target: ({ id }) => ({ table: 'pets_treatments', id }),
	title: 'Take back adding a treatment',
	draftTitle: 'pets:draft_title_undo_treatment',
	input: z.object({
		id: PetTreatmentIdSchema,
		completion: TreatmentCompletionSchema.optional(),
	}),
	output: z.object({ ok: z.literal(true) }),
	approval: { unless: petsEdit.id },
	async run(uow, { id, completion }) {
		const row = await tables(uow.db)
			.selectFrom('pets_treatments')
			.select('pet_id')
			.where('id', '=', id)
			.executeTakeFirst();
		if (row) await tables(uow.db).deleteFrom('pets_treatments').where('id', '=', id).execute();
		if (completion) {
			try {
				await uow.run('records.undoCompletion', {
					id: completion.obligationId,
					...completion.before,
				});
			} catch (error) {
				if (!isFamosError(error) || error.code !== 'not_found') throw error;
			}
		}
		if (row) uow.emit(petChanged, { petId: row.pet_id });
		return { ok: true as const };
	},
});

const MAX_CONTEXT = 50;

/**
 * What the AI may know about the household's pets, so a vet card or receipt can name the right
 * one. Read by the Inbox as the AI actor; a locked area refuses it. No chip number, no notes.
 */
export const aiContext = defineAction({
	id: 'pets.aiContext',
	title: 'Pets, for the AI',
	input: z.object({}),
	output: AiContextSchema,
	readOnly: true,
	requires: petsView.id,
	ai: {
		thing: 'pets.pets',
		label: 'pets:agent_read_pets',
		description:
			'Lists the household pets: name, species and breed. Use it to find which pet a question is about.',
	},
	async run(uow) {
		const rows = await tables(uow.db)
			.selectFrom('pets_pets')
			.selectAll()
			.where('archived_at', 'is', null)
			.orderBy('created_at')
			.limit(MAX_CONTEXT)
			.execute();
		return {
			kind: RECORD_KIND,
			label: 'Pets',
			items: rows.map((r) => {
				const details = [r.species, r.breed].filter(Boolean).join(', ');
				return { id: r.id, label: r.name, ...(details && { details }), url: petUrl(r.id) };
			}),
		};
	},
});

export const listPets = defineRoute({
	method: 'get',
	path: '/pets',
	operationId: 'pets.listPets',
	summary: 'The household’s pets',
	requires: petsView.id,
	response: z.array(PetSchema),
	async handle(ctx) {
		const rows = await tables(ctx.db)
			.selectFrom('pets_pets')
			.selectAll()
			.where('archived_at', 'is', null)
			.orderBy('created_at')
			.orderBy('id')
			.execute();
		return rows.map(toPet);
	},
});

export const getPet = defineRoute({
	method: 'get',
	path: '/pets/{petId}',
	operationId: 'pets.getPet',
	summary: 'One pet',
	requires: petsView.id,
	params: z.object({ petId: PetIdSchema }),
	response: PetSchema,
	async handle(ctx, { params }) {
		const row = await tables(ctx.db)
			.selectFrom('pets_pets')
			.selectAll()
			.where('id', '=', params.petId)
			.where('archived_at', 'is', null)
			.executeTakeFirst();
		if (!row) throw new FamosError('not_found', 'Pet not found');
		return toPet(row);
	},
});

/** The treatments of a pet for the AI (the assistant, or an agent whose key opens them). */
export const treatmentsForAgents = defineAction({
	id: 'pets.treatments',
	title: 'The treatments of a pet',
	input: z.object({ petId: PetIdSchema }),
	output: z.object({
		treatments: z.array(
			PetTreatmentSchema.pick({ id: true, petId: true, kind: true, givenOn: true, product: true }),
		),
	}),
	readOnly: true,
	requires: petsView.id,
	ai: {
		thing: 'pets.treatments',
		label: 'pets:agent_read_treatments',
		description:
			'Lists the vaccinations, parasite treatments, checkups and medication a pet was given, newest first. Use it to find one before removing it or taking it back.',
	},
	async run(uow, { petId }) {
		const rows = await tables(uow.db)
			.selectFrom('pets_treatments')
			.selectAll()
			.where('pet_id', '=', petId)
			.orderBy('given_on', 'desc')
			.orderBy('created_at', 'desc')
			.orderBy('id', 'desc')
			.limit(MAX_CONTEXT)
			.execute();
		return {
			treatments: rows.map(toTreatment).map(({ id, petId, kind, givenOn, product }) => ({
				id,
				petId,
				kind,
				givenOn,
				product,
			})),
		};
	},
});

export const listTreatments = defineRoute({
	method: 'get',
	path: '/pets/{petId}/treatments',
	operationId: 'pets.listTreatments',
	summary: 'The treatment history of a pet, newest first',
	requires: petsView.id,
	params: z.object({ petId: PetIdSchema }),
	response: z.array(PetTreatmentSchema),
	async handle(ctx, { params }) {
		const rows = await tables(ctx.db)
			.selectFrom('pets_treatments')
			.selectAll()
			.where('pet_id', '=', params.petId)
			.orderBy('given_on', 'desc')
			.orderBy('created_at', 'desc')
			.orderBy('id', 'desc')
			.execute();
		return rows.map(toTreatment);
	},
});
