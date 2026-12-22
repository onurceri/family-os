import { addPickedObligations } from '@famos/ext-records/contract';
import {
	AiContextSchema,
	assertActiveMembers,
	defineAction,
	defineEvent,
	defineRoute,
	FamosError,
	selfOf,
	storedAsWhole,
	type UnitOfWork,
} from '@famos/sdk';
import { z } from 'zod';
import {
	AddLogSchema,
	AddVehicleSchema,
	ChangeVehicleSchema,
	RECORD_KIND,
	UpdateVehicleSchema,
	VEHICLE_AUDIENCE,
	VEHICLE_PRESETS,
	VehicleFieldsSchema,
	VehicleIdSchema,
	VehicleLogIdSchema,
	VehicleLogSchema,
	VehicleSchema,
	vehicleChangedPayload,
	vehicleUrl,
} from '../contract/index.ts';
import { vehiclesEdit, vehiclesView } from './capabilities.ts';
import { tables, toLog, toVehicle, type VehicleRow } from './store.ts';

export const vehicleChanged = defineEvent('vehicles.vehicle.changed', vehicleChangedPayload, {
	audience: 'vehicles.view',
});

const memberId = selfOf;

async function load(uow: UnitOfWork, id: string): Promise<VehicleRow> {
	const row = await tables(uow.db)
		.selectFrom('vehicles_vehicles')
		.selectAll()
		.where('id', '=', id)
		.where('archived_at', 'is', null)
		.executeTakeFirst();
	if (!row) throw new FamosError('not_found', 'Vehicle not found');
	return row;
}

const fieldsOf = (v: z.output<typeof VehicleFieldsSchema>) => ({
	name: v.name,
	plate: v.plate,
	make: v.make,
	model: v.model,
	year: v.year ?? null,
	fuel: v.fuel,
	vin: v.vin || null,
	member_ids: JSON.stringify([...new Set(v.memberIds)]),
	notes: v.notes || null,
});

export const addVehicle = defineAction({
	id: 'vehicles.addVehicle',
	title: 'Add a vehicle',
	draftTitle: 'vehicles:draft_title_add_vehicle',
	input: AddVehicleSchema,
	output: VehicleSchema,
	approval: { unless: vehiclesEdit.id },
	undo: ({ id }) => ({ actionId: 'vehicles.archiveVehicle', input: { id } }),
	ai: {
		thing: 'vehicles.vehicles',
		direct: true,
		description:
			'Add a household vehicle: its name and, when known, plate, make, model, year and who drives it. Only for a vehicle the family has; look at the vehicles first so none is added twice.',
		guidance: 'memberIds are references of the people who drive it. Leave obligations out.',
	},
	async alreadyThere(ctx, input) {
		const row = await tables(ctx.db)
			.selectFrom('vehicles_vehicles')
			.select('id')
			.where('archived_at', 'is', null)
			.where((eb) =>
				input.plate
					? eb.or([eb('name', '=', input.name), eb('plate', '=', input.plate)])
					: eb('name', '=', input.name),
			)
			.executeTakeFirst();
		return row !== undefined;
	},
	async run(uow, { obligations, ...input }) {
		await assertActiveMembers(uow, input.memberIds, 'memberIds');
		const now = uow.clock.now();
		const row: VehicleRow = {
			id: uow.ids.next('vehicle'),
			...fieldsOf({ ...input, memberIds: input.memberIds }),
			created_by: memberId(uow.actor),
			created_at: now,
			updated_at: now,
			archived_at: null,
		};
		await tables(uow.db).insertInto('vehicles_vehicles').values(row).execute();
		// What usually needs doing, as picked: the repeat and lead time are the person's, the preset only suggests them.
		await addPickedObligations(
			uow,
			{
				id: row.id,
				kind: RECORD_KIND,
				name: row.name,
				url: vehicleUrl(row.id),
				audience: VEHICLE_AUDIENCE,
				presets: VEHICLE_PRESETS,
			},
			obligations,
		);
		uow.emit(vehicleChanged, { vehicleId: row.id });
		return toVehicle(row);
	},
});

export const updateVehicle = defineAction({
	id: 'vehicles.updateVehicle',
	target: ({ id }) => ({ table: 'vehicles_vehicles', id, liveColumn: 'archived_at' }),
	title: 'Change a vehicle',
	draftTitle: 'vehicles:draft_title_update_vehicle',
	input: UpdateVehicleSchema,
	// Waiting from when a field left out meant empty (or its default): read that way.
	storedInput: storedAsWhole(VehicleFieldsSchema, 'vehicle'),
	output: VehicleSchema.extend({ before: UpdateVehicleSchema.shape.vehicle.optional() }),
	approval: { unless: vehiclesEdit.id },
	undo: ({ id, before }) =>
		before ? { actionId: 'vehicles.updateVehicle', input: { id, vehicle: before } } : null,
	ai: {
		thing: 'vehicles.vehicles',
		direct: true,
		agentsOnly: true,
		description:
			'Change a household vehicle: send every field as it should be afterwards (read the vehicle first and keep what does not change).',
		guidance: 'id is the vehicle’s reference. memberIds are references of the people who drive it.',
	},
	async run(uow, { id, vehicle }) {
		const row = await load(uow, id);
		const before = UpdateVehicleSchema.shape.vehicle.parse(toVehicle(row));
		// Only new people are checked: one removed from the family stays until someone changes it.
		const added = vehicle.memberIds.filter((m) => !before.memberIds.includes(m));
		await assertActiveMembers(uow, added, 'memberIds');
		const patch = { ...fieldsOf(vehicle), updated_at: uow.clock.now() };
		await tables(uow.db).updateTable('vehicles_vehicles').set(patch).where('id', '=', id).execute();
		// Lists that span records ("Coming up", reminders) show the name.
		if (patch.name !== row.name) {
			await uow.run('records.renameRecord', {
				recordId: id,
				name: patch.name,
				url: vehicleUrl(id),
			});
		}
		uow.emit(vehicleChanged, { vehicleId: id });
		return { ...toVehicle({ ...row, ...patch }), before };
	},
});

/**
 * Changes some details of a vehicle and keeps the rest, for the AI and agents: they send only
 * what changes. Taken back by putting the whole vehicle as it was.
 */
export const changeVehicle = defineAction({
	id: 'vehicles.changeVehicle',
	target: ({ id }) => ({ table: 'vehicles_vehicles', id, liveColumn: 'archived_at' }),
	title: 'Change some details of a vehicle',
	draftTitle: 'vehicles:draft_title_change_vehicle',
	input: ChangeVehicleSchema,
	output: VehicleSchema.extend({ before: UpdateVehicleSchema.shape.vehicle }),
	approval: { unless: vehiclesEdit.id },
	// The vehicle by its name on record, whatever the caller called it.
	async subject(ctx, { id }) {
		const row = await tables(ctx.db)
			.selectFrom('vehicles_vehicles')
			.select('name')
			.where('id', '=', id)
			.where('archived_at', 'is', null)
			.executeTakeFirst();
		return row?.name ?? null;
	},
	// What the fields it changes hold now, for the card's "old → new".
	async currentValues(ctx, { id, vehicleName: _vehicleName, ...given }) {
		const row = await tables(ctx.db)
			.selectFrom('vehicles_vehicles')
			.selectAll()
			.where('id', '=', id)
			.where('archived_at', 'is', null)
			.executeTakeFirst();
		if (!row) return null;
		const now: Record<string, unknown> = toVehicle(row);
		return Object.fromEntries(
			Object.entries(given)
				.filter(([, v]) => v !== undefined)
				.map(([k]) => [k, now[k] ?? null]),
		);
	},
	undo: ({ id, before }) => ({
		actionId: 'vehicles.updateVehicle',
		input: { id, vehicle: before },
	}),
	ai: {
		thing: 'vehicles.vehicles',
		direct: true,
		description:
			'Change some details of a household vehicle: its name, plate, make, model, year, fuel, VIN, who drives it or notes.',
		guidance:
			'id is the vehicle’s reference; look it up first. Give only the fields that change and leave every other field out: a field left out stays as it is. memberIds are references of the people who drive it, the whole list as it should be. vehicleName is the vehicle as the person named it.',
	},
	async run(uow, { id, vehicleName: _vehicleName, ...given }) {
		const row = await load(uow, id);
		const before = UpdateVehicleSchema.shape.vehicle.parse(toVehicle(row));
		const vehicle = VehicleFieldsSchema.parse({
			...before,
			...Object.fromEntries(Object.entries(given).filter(([, v]) => v !== undefined)),
		});
		const added = vehicle.memberIds.filter((m) => !before.memberIds.includes(m));
		await assertActiveMembers(uow, added, 'memberIds');
		const patch = { ...fieldsOf(vehicle), updated_at: uow.clock.now() };
		await tables(uow.db).updateTable('vehicles_vehicles').set(patch).where('id', '=', id).execute();
		if (patch.name !== row.name) {
			await uow.run('records.renameRecord', {
				recordId: id,
				name: patch.name,
				url: vehicleUrl(id),
			});
		}
		uow.emit(vehicleChanged, { vehicleId: id });
		return { ...toVehicle({ ...row, ...patch }), before };
	},
});

/** Hides the vehicle and its obligations and papers (kept, no more reminders). */
export const archiveVehicle = defineAction({
	id: 'vehicles.archiveVehicle',
	ai: { agentsOnly: true, thing: 'vehicles.remove', description: 'Archive a vehicle' },
	target: ({ id }) => ({ table: 'vehicles_vehicles', id, liveColumn: 'archived_at' }),
	title: 'Archive a vehicle',
	draftTitle: 'vehicles:draft_title_archive_vehicle',
	input: z.object({ id: VehicleIdSchema }),
	output: z.object({ ok: z.literal(true) }),
	approval: { unless: vehiclesEdit.id },
	async run(uow, { id }) {
		await load(uow, id);
		const now = uow.clock.now();
		await tables(uow.db)
			.updateTable('vehicles_vehicles')
			.set({ archived_at: now, updated_at: now })
			.where('id', '=', id)
			.execute();
		await uow.run('records.archiveForRecord', { recordId: id });
		uow.emit(vehicleChanged, { vehicleId: id });
		return { ok: true as const };
	},
});

export const addLog = defineAction({
	id: 'vehicles.addLog',
	target: ({ vehicleId }) => ({
		table: 'vehicles_vehicles',
		id: vehicleId,
		liveColumn: 'archived_at',
	}),
	title: 'Add a service or repair entry',
	draftTitle: 'vehicles:draft_title_add_log',
	input: AddLogSchema,
	output: VehicleLogSchema,
	approval: { unless: vehiclesEdit.id },
	// The vehicle by its name on record: a form sends only its id.
	async subject(ctx, { vehicleId }) {
		const row = await tables(ctx.db)
			.selectFrom('vehicles_vehicles')
			.select('name')
			.where('id', '=', vehicleId)
			.where('archived_at', 'is', null)
			.executeTakeFirst();
		return row?.name ?? null;
	},
	undo: (log) => ({ actionId: 'vehicles.removeLog', input: { id: log.id } }),
	ai: {
		thing: 'vehicles.log',
		direct: true,
		description:
			'Record a service or repair of a household vehicle from an invoice, a service receipt or a message: the date, the place and what was done. The vehicle must be one of the household vehicles.',
		guidance:
			'vehicleId is the vehicle’s reference from the vehicles list; look the vehicle up first, and when it is not there, say so instead. doneOn is the date of the work. kind is service for regular maintenance, repair for fixing something, other otherwise. place is the garage. notes say what was done in a few words; a mileage may be written there. Do not put amounts of money anywhere. vehicleName is the vehicle as listed.',
	},
	async alreadyThere(ctx, input) {
		const row = await tables(ctx.db)
			.selectFrom('vehicles_logs')
			.select('id')
			.where('vehicle_id', '=', input.vehicleId)
			.where('done_on', '=', input.doneOn)
			.where('kind', '=', input.kind)
			.executeTakeFirst();
		return row !== undefined;
	},
	async run(uow, input) {
		await load(uow, input.vehicleId);
		const row = {
			id: uow.ids.next('vehicle_log'),
			vehicle_id: input.vehicleId,
			kind: input.kind,
			done_on: input.doneOn,
			place: input.place || null,
			notes: input.notes || null,
			document_id: input.documentId ?? null,
			created_by: memberId(uow.actor),
			created_at: uow.clock.now(),
		};
		await tables(uow.db).insertInto('vehicles_logs').values(row).execute();
		uow.emit(vehicleChanged, { vehicleId: input.vehicleId });
		return toLog(row);
	},
});

export const removeLog = defineAction({
	id: 'vehicles.removeLog',
	ai: {
		agentsOnly: true,
		thing: 'vehicles.remove',
		description: 'Remove a service or repair entry',
	},
	target: ({ id }) => ({ table: 'vehicles_logs', id }),
	title: 'Remove a service or repair entry',
	draftTitle: 'vehicles:draft_title_remove_log',
	input: z.object({ id: VehicleLogIdSchema }),
	output: z.object({ ok: z.literal(true) }),
	approval: { unless: vehiclesEdit.id },
	async run(uow, { id }) {
		const row = await tables(uow.db)
			.selectFrom('vehicles_logs')
			.select('vehicle_id')
			.where('id', '=', id)
			.executeTakeFirst();
		if (!row) throw new FamosError('not_found', 'Entry not found');
		await tables(uow.db).deleteFrom('vehicles_logs').where('id', '=', id).execute();
		uow.emit(vehicleChanged, { vehicleId: row.vehicle_id });
		return { ok: true as const };
	},
});

const MAX_CONTEXT = 50;
const FUEL_WORDS = {
	petrol: 'petrol',
	diesel: 'diesel',
	hybrid: 'hybrid',
	electric: 'electric',
	lpg: 'LPG',
	other: '',
} as const;

/**
 * What the AI may know about the household's vehicles, so a shared policy or invoice can name
 * the right one. Read by the Inbox as the AI actor; a locked area refuses it. No VIN, no notes.
 */
export const aiContext = defineAction({
	id: 'vehicles.aiContext',
	title: 'Vehicles, for the AI',
	input: z.object({}),
	output: AiContextSchema,
	readOnly: true,
	requires: vehiclesView.id,
	ai: {
		thing: 'vehicles.vehicles',
		label: 'vehicles:agent_read_vehicles',
		description:
			'Lists the household vehicles: name, plate, make, model, year and fuel. Use it to find which vehicle a question is about.',
	},
	async run(uow) {
		const rows = await tables(uow.db)
			.selectFrom('vehicles_vehicles')
			.selectAll()
			.where('archived_at', 'is', null)
			.orderBy('created_at')
			.limit(MAX_CONTEXT)
			.execute();
		return {
			kind: RECORD_KIND,
			label: 'Vehicles',
			items: rows.map((r) => {
				const details = [
					r.plate,
					[r.make, r.model, r.year].filter(Boolean).join(' '),
					FUEL_WORDS[r.fuel],
				]
					.filter(Boolean)
					.join(', ');
				return {
					id: r.id,
					label: r.name,
					...(details && { details }),
					url: vehicleUrl(r.id),
				};
			}),
		};
	},
});

export const listVehicles = defineRoute({
	method: 'get',
	path: '/vehicles',
	operationId: 'vehicles.listVehicles',
	summary: 'The household’s vehicles',
	requires: vehiclesView.id,
	response: z.array(VehicleSchema),
	async handle(ctx) {
		const rows = await tables(ctx.db)
			.selectFrom('vehicles_vehicles')
			.selectAll()
			.where('archived_at', 'is', null)
			.orderBy('created_at')
			.orderBy('id')
			.execute();
		return rows.map(toVehicle);
	},
});

export const getVehicle = defineRoute({
	method: 'get',
	path: '/vehicles/{vehicleId}',
	operationId: 'vehicles.getVehicle',
	summary: 'One vehicle',
	requires: vehiclesView.id,
	params: z.object({ vehicleId: VehicleIdSchema }),
	response: VehicleSchema,
	async handle(ctx, { params }) {
		const row = await tables(ctx.db)
			.selectFrom('vehicles_vehicles')
			.selectAll()
			.where('id', '=', params.vehicleId)
			.where('archived_at', 'is', null)
			.executeTakeFirst();
		if (!row) throw new FamosError('not_found', 'Vehicle not found');
		return toVehicle(row);
	},
});

/** The log of a vehicle for the AI (the assistant, or an agent whose key opens it). */
export const logsForAgents = defineAction({
	id: 'vehicles.logs',
	title: 'The service and repair log of a vehicle',
	input: z.object({ vehicleId: VehicleIdSchema }),
	output: z.object({
		logs: z.array(
			VehicleLogSchema.pick({ id: true, vehicleId: true, kind: true, doneOn: true, place: true }),
		),
	}),
	readOnly: true,
	requires: vehiclesView.id,
	ai: {
		thing: 'vehicles.log',
		label: 'vehicles:agent_read_logs',
		description:
			'Lists the services, repairs and other work done on a vehicle, newest first. Use it to find an entry before removing it.',
	},
	async run(uow, { vehicleId }) {
		const rows = await tables(uow.db)
			.selectFrom('vehicles_logs')
			.selectAll()
			.where('vehicle_id', '=', vehicleId)
			.orderBy('done_on', 'desc')
			.orderBy('created_at', 'desc')
			.orderBy('id', 'desc')
			.limit(MAX_CONTEXT)
			.execute();
		return {
			logs: rows.map(toLog).map(({ id, vehicleId, kind, doneOn, place }) => ({
				id,
				vehicleId,
				kind,
				doneOn,
				place,
			})),
		};
	},
});

export const listLogs = defineRoute({
	method: 'get',
	path: '/vehicles/{vehicleId}/logs',
	operationId: 'vehicles.listLogs',
	summary: 'The service and repair log of a vehicle, newest first',
	requires: vehiclesView.id,
	params: z.object({ vehicleId: VehicleIdSchema }),
	response: z.array(VehicleLogSchema),
	async handle(ctx, { params }) {
		const rows = await tables(ctx.db)
			.selectFrom('vehicles_logs')
			.selectAll()
			.where('vehicle_id', '=', params.vehicleId)
			.orderBy('done_on', 'desc')
			.orderBy('created_at', 'desc')
			.orderBy('id', 'desc')
			.execute();
		return rows.map(toLog);
	},
});
