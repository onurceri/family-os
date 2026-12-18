import { defineAction, defineRoute, FamosError, storedAsWhole, type UnitOfWork } from '@famos/sdk';
import { z } from 'zod';
import {
	AddServiceSchema,
	HomeIdSchema,
	ServiceFieldsSchema,
	ServiceIdSchema,
	ServiceSchema,
	serviceUrl,
	UpdateServiceSchema,
} from '../contract/index.ts';
import { homeEdit, homeView } from './capabilities.ts';
import { SERVICE_SEARCH_KIND } from './search.ts';
import { homeChanged, loadHome, memberId } from './shared.ts';
import { type ServiceRow, tables, toService } from './store.ts';

async function loadService(uow: UnitOfWork, id: string): Promise<ServiceRow> {
	const row = await tables(uow.db)
		.selectFrom('home_services')
		.selectAll()
		.where('id', '=', id)
		.where('archived_at', 'is', null)
		.executeTakeFirst();
	if (!row) throw new FamosError('not_found', 'Service not found');
	return row;
}

/**
 * The stored fields of a service. `account_number` is what is kept already unless whoever asked
 * for the change may edit the home: only they can read it, so only they can change it.
 */
const fieldsOf = (
	uow: UnitOfWork,
	s: z.output<typeof ServiceFieldsSchema>,
	kept: string | null = null,
) => ({
	kind: s.kind,
	provider: s.provider,
	account_number: uow.proposerCan(homeEdit.id) ? s.accountNumber || null : kept,
	due_day: s.dueDay ?? null,
	notes: s.notes || null,
});

/**
 * Services (electricity, internet, dues…): who the household pays and under which account. The
 * billing day is informational: there are no amounts and no "paid".
 */
export const addService = defineAction({
	id: 'home.addService',
	target: ({ homeId }) => ({ table: 'home_homes', id: homeId, liveColumn: 'archived_at' }),
	title: 'Add a utility or subscription',
	draftTitle: 'home:draft_title_add_service',
	input: AddServiceSchema,
	output: ServiceSchema,
	approval: { unless: homeEdit.id },
	undo: ({ id }) => ({ actionId: 'home.archiveService', input: { id } }),
	ai: {
		thing: 'home.services',
		direct: true,
		agentsOnly: true,
		description: 'Add a utility or subscription (electricity, internet, dues…) to a home.',
		guidance: 'Only when asked; one service per provider and kind.',
	},
	async alreadyThere(ctx, input) {
		const row = await tables(ctx.db)
			.selectFrom('home_services')
			.select('id')
			.where('home_id', '=', input.homeId)
			.where('archived_at', 'is', null)
			.where('kind', '=', input.kind)
			.where('provider', '=', input.provider)
			.executeTakeFirst();
		return row !== undefined;
	},
	async run(uow, { homeId, ...input }) {
		await loadHome(uow, homeId);
		const now = uow.clock.now();
		const row: ServiceRow = {
			id: uow.ids.next('home_service'),
			home_id: homeId,
			...fieldsOf(uow, input),
			created_by: memberId(uow.actor),
			created_at: now,
			updated_at: now,
			archived_at: null,
		};
		await tables(uow.db).insertInto('home_services').values(row).execute();
		await uow.ai.reindex(SERVICE_SEARCH_KIND, row.id);
		uow.emit(homeChanged, { homeId });
		return toService(row, true);
	},
});

export const updateService = defineAction({
	id: 'home.updateService',
	ai: { agentsOnly: true, thing: 'home.services', description: 'Change a utility or subscription' },
	target: ({ id }) => ({ table: 'home_services', id, liveColumn: 'archived_at' }),
	title: 'Change a utility or subscription',
	draftTitle: 'home:draft_title_update_service',
	input: UpdateServiceSchema,
	// Waiting from when a field left out meant empty (or its default): read that way.
	storedInput: storedAsWhole(ServiceFieldsSchema, 'service'),
	output: ServiceSchema,
	approval: { unless: homeEdit.id },
	async run(uow, { id, service }) {
		const row = await loadService(uow, id);
		const patch = { ...fieldsOf(uow, service, row.account_number), updated_at: uow.clock.now() };
		await tables(uow.db).updateTable('home_services').set(patch).where('id', '=', id).execute();
		await uow.ai.reindex(SERVICE_SEARCH_KIND, id);
		// A service is known by its provider in lists that span records.
		if (patch.provider !== row.provider) {
			await uow.run('records.renameRecord', {
				recordId: id,
				name: patch.provider,
				url: serviceUrl(id),
			});
		}
		uow.emit(homeChanged, { homeId: row.home_id });
		return toService({ ...row, ...patch }, true);
	},
});

/** Hides the service and its obligations and papers (kept, no more reminders). */
export const archiveService = defineAction({
	id: 'home.archiveService',
	ai: { agentsOnly: true, thing: 'home.remove', description: 'Archive a utility or subscription' },
	target: ({ id }) => ({ table: 'home_services', id, liveColumn: 'archived_at' }),
	title: 'Archive a utility or subscription',
	draftTitle: 'home:draft_title_archive_service',
	input: z.object({ id: ServiceIdSchema }),
	output: z.object({ ok: z.literal(true) }),
	approval: { unless: homeEdit.id },
	async run(uow, { id }) {
		const row = await loadService(uow, id);
		const now = uow.clock.now();
		await tables(uow.db)
			.updateTable('home_services')
			.set({ archived_at: now, updated_at: now })
			.where('id', '=', id)
			.execute();
		await uow.run('records.archiveForRecord', { recordId: id });
		await uow.ai.remove(SERVICE_SEARCH_KIND, id);
		uow.emit(homeChanged, { homeId: row.home_id });
		return { ok: true as const };
	},
});

export const listServices = defineRoute({
	method: 'get',
	path: '/services',
	operationId: 'home.listServices',
	summary: 'The utilities and subscriptions of the household’s homes, optionally of one home',
	requires: homeView.id,
	query: z.object({ homeId: HomeIdSchema.optional() }),
	response: z.array(ServiceSchema),
	async handle(ctx, { query, actor }) {
		let q = tables(ctx.db).selectFrom('home_services').selectAll().where('archived_at', 'is', null);
		if (query.homeId) q = q.where('home_id', '=', query.homeId);
		return (await q.orderBy('created_at').orderBy('id').execute()).map((row) =>
			toService(row, ctx.access.can(actor, homeEdit.id)),
		);
	},
});

/** The same for an outside agent whose key opens utilities and subscriptions; no account numbers. */
export const servicesForAgents = defineAction({
	id: 'home.services',
	title: 'The utilities and subscriptions',
	input: z.object({ homeId: HomeIdSchema.optional().describe('Only those of this home') }),
	output: z.object({
		services: z.array(
			ServiceSchema.pick({ id: true, homeId: true, kind: true, provider: true, dueDay: true }),
		),
	}),
	readOnly: true,
	requires: homeView.id,
	ai: {
		thing: 'home.services',
		label: 'home:agent_read_services',
		agentsOnly: true,
		description:
			'Lists the utilities and subscriptions of the homes (electricity, internet, streaming…) by kind and provider. Use it to find one before changing or archiving it.',
	},
	async run(uow, { homeId }) {
		let q = tables(uow.db).selectFrom('home_services').selectAll().where('archived_at', 'is', null);
		if (homeId) q = q.where('home_id', '=', homeId);
		const rows = await q.orderBy('created_at').orderBy('id').limit(200).execute();
		return {
			services: rows.map((row) => ({
				id: row.id,
				homeId: row.home_id,
				kind: row.kind,
				provider: row.provider,
				dueDay: row.due_day,
			})),
		};
	},
});

export const getService = defineRoute({
	method: 'get',
	path: '/services/{serviceId}',
	operationId: 'home.getService',
	summary: 'One utility or subscription',
	requires: homeView.id,
	params: z.object({ serviceId: ServiceIdSchema }),
	response: ServiceSchema,
	async handle(ctx, { params, actor }) {
		const row = await tables(ctx.db)
			.selectFrom('home_services')
			.selectAll()
			.where('id', '=', params.serviceId)
			.where('archived_at', 'is', null)
			.executeTakeFirst();
		if (!row) throw new FamosError('not_found', 'Service not found');
		return toService(row, ctx.access.can(actor, homeEdit.id));
	},
});
