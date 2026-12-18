import {
	changePresenter,
	type DraftPresenter,
	draftDate,
	givenFieldRows,
	type PresenterContext,
	removalPresenter,
} from '@famos/ui/slots';
import { PawPrint, Syringe } from '@lucide/svelte';
import type { AddPetInput, AddTreatmentInput } from '../contract/index.js';

/** How a suggested pet reads in the Inbox. */
export const addPetPresenter: DraftPresenter<AddPetInput> = {
	actionId: 'pets.addPet',
	kind: (c) => c.t('pets:kind_pet'),
	icon: PawPrint,
	title: (input) => input.name,
	fields: (input, c) => [
		...(input.species
			? [
					{
						label: c.t('pets:draft_species'),
						value: c.t(`pets:species_${input.species}`),
						path: 'species',
					},
				]
			: []),
		...(input.birthDate
			? [{ label: c.t('pets:born'), value: draftDate(input.birthDate, c), path: 'birthDate' }]
			: []),
	],
	approveLabel: (c) => c.t('pets:draft_approve_add'),
};

/** A treatment, as the AI reads it from a vet card or receipt or a person suggests it. */
export const addTreatmentPresenter: DraftPresenter<AddTreatmentInput & { label?: string }> = {
	actionId: 'pets.addTreatment',
	kind: (c) => c.t('pets:kind_treatment'),
	icon: Syringe,
	// The pet's name on record (stored with the draft), else the one a model read.
	title: (input, c) => {
		const pet = input.label || input.petName;
		const kind = c.t(`pets:treatment_kind_${input.kind ?? 'vaccination'}`);
		return pet ? `${pet} · ${kind}` : kind;
	},
	fields: (input, c) => [
		{ label: c.t('pets:draft_date'), value: draftDate(input.givenOn, c), path: 'givenOn' },
		...(input.product
			? [{ label: c.t('pets:draft_product'), value: input.product, path: 'product' }]
			: []),
		...(input.batch ? [{ label: c.t('pets:draft_batch'), value: input.batch, path: 'batch' }] : []),
		...(input.vet ? [{ label: c.t('pets:draft_vet'), value: input.vet, path: 'vet' }] : []),
		...(input.notes ? [{ label: c.t('pets:draft_notes'), value: input.notes, path: 'notes' }] : []),
	],
	approveLabel: (c) => c.t('pets:draft_approve_treatment'),
};

/** A suggestion to remove a treatment: its mark on the row says it would be removed. */
export const removeTreatmentPresenter = removalPresenter({
	actionId: 'pets.removeTreatment',
	kindKey: 'pets:kind_treatment',
	titleKey: 'pets:draft_title_remove_treatment',
	icon: Syringe,
});

/** A suggestion to archive a pet: its page says it would be removed. */
export const archivePetPresenter = removalPresenter({
	actionId: 'pets.archivePet',
	kindKey: 'pets:kind_pet',
	titleKey: 'pets:draft_title_archive_pet',
	icon: PawPrint,
});

/** A change to a pet an agent suggests. */
export const updatePetPresenter = changePresenter<{
	pet?: { name?: string; birthDate?: string | null };
	birthDate?: string;
}>({
	actionId: 'pets.updatePet',
	kindKey: 'pets:kind_pet',
	titleKey: 'pets:draft_title_update_pet',
	icon: PawPrint,
	name: (input) => input.pet?.name,
	fields: (input, c) => {
		const day = input.pet?.birthDate ?? input.birthDate;
		return day
			? [{ label: c.t('pets:born'), value: draftDate(day, c), path: 'pet.birthDate' }]
			: [];
	},
});

/** Names of members by id, for a "who" row. */
const memberNames = (c: PresenterContext) => (value: unknown) =>
	(Array.isArray(value) ? value : [])
		.map((id) => c.members.find((m) => m.id === id)?.displayName ?? '')
		.filter(Boolean)
		.join(', ');

/**
 * A change to some details of a pet the assistant or an agent suggests: a row for each detail it
 * changes, "old → new".
 */
export const changePetPresenter = changePresenter<
	{ name?: string; petName?: string } & Record<string, unknown>
>({
	actionId: 'pets.changePet',
	kindKey: 'pets:kind_pet',
	titleKey: 'pets:draft_title_change_pet',
	icon: PawPrint,
	name: (input) => input.petName ?? input.name,
	fields: (input, c, before) =>
		givenFieldRows(
			input,
			[
				{ path: 'name', label: c.t('pets:field_name') },
				{
					path: 'species',
					label: c.t('pets:field_species'),
					show: (v) => c.t(`pets:species_${v}`),
				},
				{ path: 'breed', label: c.t('pets:field_breed') },
				{ path: 'sex', label: c.t('pets:field_sex'), show: (v) => c.t(`pets:sex_${v}`) },
				{ path: 'birthDate', label: c.t('pets:born'), show: (v) => draftDate(String(v), c) },
				{ path: 'chipNumber', label: c.t('pets:field_chip') },
				{ path: 'vet', label: c.t('pets:field_vet') },
				{ path: 'memberIds', label: c.t('pets:field_members'), show: memberNames(c) },
				{ path: 'notes', label: c.t('pets:field_notes') },
			],
			before,
		),
});
