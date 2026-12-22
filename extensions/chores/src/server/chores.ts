import {
	assertActiveMembers,
	type DuplicateContext,
	defineAction,
	defineRoute,
	FamosError,
	resolvePeople,
	storedAsWhole,
	type UnitOfWork,
} from '@famos/sdk';
import { compareDates, DAY_MS, type Recurrence, todayIn } from '@famos/time';
import { z } from 'zod';
import {
	CHORES_EDIT,
	type Chore,
	ChoreDetailSchema,
	ChoreDetailsSchema,
	ChoreIdSchema,
	ChoreSchema,
	type Completion,
	CompletionIdSchema,
	CreateChoreSchema,
	LEAST_DONE_DAYS,
	MarkDoneResultSchema,
	MarkDoneSchema,
	MemberIdSchema,
	OkSchema,
	SetAssigneesResultSchema,
	SetAssigneesSchema,
	UndoDoneSchema,
	UpdateChoreSchema,
} from '../contract/index.ts';
import { choresEdit, choresUse, choresView } from './capabilities.ts';
import { reverseCredit } from './points.ts';
import { api } from './public.ts';
import { scheduleChoreReminder } from './reminders.ts';
import { holderOf, nextAssignee } from './rotation.ts';
import { dueAfterDone, dueFrom } from './schedule.ts';
import {
	activeIds,
	choresChanged,
	choreView,
	choreViews,
	loadChore,
	memberIdOf,
} from './shared.ts';
import { type ChoreRow, parseRecurrence, rewardsOn, tables } from './store.ts';

/** A finished one-off chore stays on the list this long. */
const DONE_VISIBLE_MS = 7 * DAY_MS;
const HISTORY = 30;

/** A chore by its name on record, or null when it is gone. */
const choreTitle = async (ctx: DuplicateContext, { id }: { id: string }) =>
	(
		await tables(ctx.db)
			.selectFrom('chores_chores')
			.select('title')
			.where('id', '=', id)
			.where('archived_at', 'is', null)
			.executeTakeFirst()
	)?.title ?? null;

/** Plans the reminder for a chore as it is now (after every change that can move it). */
async function scheduleReminder(uow: UnitOfWork, id: string) {
	const row = await tables(uow.db)
		.selectFrom('chores_chores')
		.selectAll()
		.where('id', '=', id)
		.executeTakeFirst();
	if (!row) return;
	await scheduleChoreReminder(
		(job, payload, o) => uow.enqueue(job, payload, o),
		row,
		uow.clock.now(),
		await uow.family.settings(),
	);
}

/** The first due date of a (changed) chore: the start for a one-off, else the first on or after `from`. */
function firstDue(recurrence: Recurrence | null, startDate: string, from: string): string {
	if (!recurrence) return startDate;
	const due = dueFrom(recurrence, startDate, from);
	if (!due) throw new FamosError('bad_request', 'That repeat ends before the first due date');
	return due;
}

async function assigneeOrder(uow: UnitOfWork, choreId: string): Promise<string[]> {
	const rows = await tables(uow.db)
		.selectFrom('chores_assignees')
		.select('member_id')
		.where('chore_id', '=', choreId)
		.orderBy('position')
		.execute();
	return rows.map((r) => r.member_id);
}

async function writeAssignees(uow: UnitOfWork, choreId: string, memberIds: readonly string[]) {
	const t = tables(uow.db);
	await t.deleteFrom('chores_assignees').where('chore_id', '=', choreId).execute();
	if (memberIds.length > 0)
		await t
			.insertInto('chores_assignees')
			.values(memberIds.map((member_id, position) => ({ chore_id: choreId, member_id, position })))
			.execute();
}

const fieldsOf = (c: z.output<typeof ChoreDetailsSchema>) => ({
	title: c.title,
	notes: c.notes || null,
	recurrence: c.recurrence ? JSON.stringify(c.recurrence) : null,
	start_date: c.startDate,
	rotation: c.rotation,
});

export const createChore = defineAction({
	id: 'chores.createChore',
	title: 'Add a chore',
	draftTitle: 'chores:draft_title_create_chore',
	input: CreateChoreSchema,
	output: ChoreSchema,
	approval: { unless: choresEdit.id },
	undo: (chore) => ({ actionId: 'chores.archiveChore', input: { id: chore.id } }),
	ai: {
		thing: 'chores.chores',
		direct: true,
		description:
			'Adds a household chore that repeats or is done once (take out the bins, empty the dishwasher, water the plants), with the people who take turns doing it. Use it when the family wants shared housework organised, not for one person’s own to-do (use a task for that).',
		guidance:
			'startDate is the first day it is due. Leave recurrence out for a one-off chore. Put the people who should take turns in assigneeIds, in the order they should go (the first one is up first); judge who can do the chore from the members’ descriptions, and leave it empty when anyone may. Use rotation round_robin to take turns, least_done to even out the load, fixed when it is always the same person. Spread chores fairly across people rather than giving them all to one.',
	},
	async alreadyThere(ctx, input) {
		const row = await tables(ctx.db)
			.selectFrom('chores_chores')
			.select('id')
			.where('archived_at', 'is', null)
			.where('title', '=', input.title)
			.executeTakeFirst();
		return row !== undefined;
	},
	async run(uow, input) {
		await assertActiveMembers(uow, input.assigneeIds, 'assigneeIds');
		const recurrence = input.recurrence ?? null;
		const nextDue = firstDue(recurrence, input.startDate, input.startDate);
		const now = uow.clock.now();
		const { timeZone } = await uow.family.settings();
		const row: ChoreRow = {
			id: uow.ids.next('chore'),
			...fieldsOf(input),
			next_due: nextDue,
			points: null,
			moved_from: null,
			assignee_id: input.assigneeIds[0] ?? null,
			created_by: memberIdOf(uow.actor),
			created_at: now,
			updated_at: now,
			archived_at: null,
			version: 0,
		};
		await tables(uow.db).insertInto('chores_chores').values(row).execute();
		await writeAssignees(uow, row.id, input.assigneeIds);
		await scheduleReminder(uow, row.id);
		uow.emit(choresChanged, { choreId: row.id });
		return choreView(uow.db, uow.family, row, todayIn(timeZone, now));
	},
});

export const updateChore = defineAction({
	id: 'chores.updateChore',
	target: ({ id }) => ({
		table: 'chores_chores',
		id,
		liveColumn: 'archived_at',
		versionColumn: 'version',
	}),
	title: 'Change a chore',
	draftTitle: 'chores:draft_title_update_chore',
	input: UpdateChoreSchema,
	// Waiting from when a field left out meant empty (or its default): read that way.
	storedInput: storedAsWhole(ChoreDetailsSchema, 'chore'),
	output: ChoreSchema.extend({
		before: UpdateChoreSchema.omit({ id: true }).optional(),
	}),
	approval: { unless: choresEdit.id },
	undo: ({ id, before }) =>
		before ? { actionId: 'chores.updateChore', input: { id, ...before } } : null,
	ai: {
		thing: 'chores.chores',
		direct: true,
		agentsOnly: true,
		description:
			'Change a chore: its title, notes, repeat, start or rotation. Give every field of the chore; onlyThisTurnOn moves just the turn that is up now.',
		guidance: 'Read the chore first and keep the fields the person did not ask to change.',
	},
	async run(uow, { id, chore, onlyThisTurnOn }) {
		const row = await loadChore(uow.db, id);
		const now = uow.clock.now();
		const { timeZone } = await uow.family.settings();
		const today = todayIn(timeZone, now);
		const was = UpdateChoreSchema.shape.chore.parse({
			title: row.title,
			notes: row.notes,
			recurrence: row.recurrence ? JSON.parse(row.recurrence) : null,
			startDate: row.start_date,
			rotation: row.rotation,
		});
		const fields = fieldsOf(chore);
		// With all but one of its people gone from the family the form offers no rotation and says
		// `fixed`: keep the one chosen, for when they are back.
		if (fields.rotation === 'fixed' && row.rotation !== 'fixed') {
			const order = await assigneeOrder(uow, id);
			const active = await activeIds(uow.family);
			if (order.length > 1 && order.filter((m) => active.has(m)).length <= 1)
				fields.rotation = row.rotation;
		}
		if (onlyThisTurnOn && row.next_due) {
			const before = { chore: was, onlyThisTurnOn: row.next_due };
			// Only this turn moves: the repeat and its start stay, the turn after follows them.
			const { start_date: _start, recurrence: _rule, ...details } = fields;
			// The turn the repeat gave, however often it has been moved since.
			const replaced = row.moved_from ?? row.next_due;
			await tables(uow.db)
				.updateTable('chores_chores')
				.set({
					...details,
					next_due: onlyThisTurnOn,
					moved_from: onlyThisTurnOn === replaced ? null : replaced,
					updated_at: now,
				})
				.where('id', '=', id)
				.execute();
			await scheduleReminder(uow, id);
			uow.emit(choresChanged, { choreId: id });
			return {
				...(await choreView(uow.db, uow.family, await loadChore(uow.db, id), today)),
				before,
			};
		}
		const recurrence = chore.recurrence ?? null;
		const patch = fields;
		// A new start or repeat moves the schedule; anything else leaves the due date alone.
		const reschedule = patch.start_date !== row.start_date || patch.recurrence !== row.recurrence;
		const nextDue = reschedule
			? firstDue(
					recurrence,
					chore.startDate,
					compareDates(chore.startDate, today) > 0 ? chore.startDate : today,
				)
			: row.next_due;
		await tables(uow.db)
			.updateTable('chores_chores')
			.set({
				...patch,
				next_due: nextDue,
				moved_from: reschedule ? null : row.moved_from,
				updated_at: now,
			})
			.where('id', '=', id)
			.execute();
		await scheduleReminder(uow, id);
		uow.emit(choresChanged, { choreId: id });
		const before = { chore: was };
		return { ...(await choreView(uow.db, uow.family, await loadChore(uow.db, id), today)), before };
	},
});

/** Hides the chore (its history stays) and stops its reminders. */
export const archiveChore = defineAction({
	id: 'chores.archiveChore',
	ai: { agentsOnly: true, thing: 'chores.remove', description: 'Archive a chore' },
	target: ({ id }) => ({ table: 'chores_chores', id, versionColumn: 'version' }),
	title: 'Archive a chore',
	draftTitle: 'chores:draft_title_archive_chore',
	input: z.object({ id: ChoreIdSchema }),
	output: OkSchema,
	approval: { unless: choresEdit.id },
	async run(uow, { id }) {
		const row = await tables(uow.db)
			.selectFrom('chores_chores')
			.select('archived_at')
			.where('id', '=', id)
			.executeTakeFirst();
		if (!row) throw new FamosError('not_found', 'Chore not found');
		if (row.archived_at !== null) return { ok: true as const };
		const now = uow.clock.now();
		await tables(uow.db)
			.updateTable('chores_chores')
			.set({ archived_at: now, updated_at: now })
			.where('id', '=', id)
			.execute();
		uow.emit(choresChanged, { choreId: id, op: 'delete' });
		return { ok: true as const };
	},
});

export const setAssignees = defineAction({
	id: 'chores.setAssignees',
	target: ({ id }) => ({
		table: 'chores_chores',
		id,
		liveColumn: 'archived_at',
		versionColumn: 'version',
	}),
	title: 'Choose who does a chore',
	draftTitle: 'chores:draft_title_set_assignees',
	description:
		'Sets the people who take turns, in order. Whoever is up now stays if still listed, else the first one is up.',
	input: SetAssigneesSchema,
	output: SetAssigneesResultSchema,
	approval: { unless: choresEdit.id },
	// The chore by its name on record, whatever title the caller sent along.
	subject: choreTitle,
	// Who takes turns now, for the card's "old → new".
	async currentValues(ctx, { id }) {
		const row = await tables(ctx.db)
			.selectFrom('chores_chores')
			.select('id')
			.where('id', '=', id)
			.where('archived_at', 'is', null)
			.executeTakeFirst();
		if (!row) return null;
		const order = await tables(ctx.db)
			.selectFrom('chores_assignees')
			.select('member_id')
			.where('chore_id', '=', id)
			.orderBy('position')
			.execute();
		const active = await activeIds(ctx.family);
		return { memberIds: order.map((r) => r.member_id).filter((m) => active.has(m)) };
	},
	undo: (r) => ({
		actionId: 'chores.setAssignees',
		input: { id: r.chore.id, memberIds: r.previousAssigneeIds },
	}),
	ai: {
		thing: 'chores.chores',
		direct: true,
		description:
			'Changes who takes turns on an existing household chore, for example to split the chores fairly between the people in the family. Use it when asked to share out, reassign or rebalance chores.',
		guidance:
			'id is the chore’s reference from the chores list. memberIds are the people in turn order (the first is up first); an empty list means anyone. Judge who can do each chore from the members’ descriptions and spread the chores evenly instead of giving one person most of them. Propose one change per chore, and repeat the chore title in choreTitle.',
	},
	async run(uow, { id, memberIds }) {
		const row = await loadChore(uow.db, id);
		const previous = await assigneeOrder(uow, id);
		// Someone already listed may have left the family since; only who is added has to be in it.
		await assertActiveMembers(
			uow,
			memberIds.filter((m) => !previous.includes(m)),
			'memberIds',
		);
		const active = await activeIds(uow.family);
		const holder = holderOf(row.assignee_id, previous, active);
		await writeAssignees(uow, id, memberIds);
		const assignee =
			holder && (memberIds as readonly string[]).includes(holder)
				? holder
				: (memberIds.find((m) => active.has(m)) ?? memberIds[0] ?? null);
		await tables(uow.db)
			.updateTable('chores_chores')
			.set({ assignee_id: assignee, updated_at: uow.clock.now() })
			.where('id', '=', id)
			.execute();
		await scheduleReminder(uow, id);
		uow.emit(choresChanged, { choreId: id });
		const { timeZone } = await uow.family.settings();
		const chore = await choreView(
			uow.db,
			uow.family,
			await loadChore(uow.db, id),
			todayIn(timeZone, uow.clock.now()),
		);
		// Without those who left: an undo could not add them again.
		return { chore, previousAssigneeIds: previous.filter((m) => active.has(m)) };
	},
});

export const markDone = defineAction({
	id: 'chores.markDone',
	expose: api.completeChore,
	target: ({ id }) => ({
		table: 'chores_chores',
		id,
		liveColumn: 'archived_at',
		versionColumn: 'version',
	}),
	offline: true,
	title: 'Mark a chore done',
	draftTitle: 'chores:draft_title_mark_done',
	description:
		'Records who did it, moves the chore to its next due date and hands it to the next person in turn. A tap on a date that has already been done changes nothing.',
	input: MarkDoneSchema,
	output: MarkDoneResultSchema,
	// A suggestion from a program sends no label: the card names the chore from the record.
	subject: choreTitle,
	requires: choresUse.id,
	// That date is already done, or the chore moved on: running it records nothing.
	async settled(ctx, { id, dueDate }) {
		const row = await tables(ctx.db)
			.selectFrom('chores_chores')
			.select('next_due')
			.where('id', '=', id)
			.where('archived_at', 'is', null)
			.executeTakeFirst();
		if (!row) return false;
		const taken = await tables(ctx.db)
			.selectFrom('chores_completions')
			.select('id')
			.where('chore_id', '=', id)
			.where('due_date', '=', dueDate)
			.where('undone_at', 'is', null)
			.executeTakeFirst();
		return taken !== undefined || row.next_due !== dueDate;
	},
	undo: ({ completion }) =>
		completion ? { actionId: 'chores.undoDone', input: { completionId: completion.id } } : null,
	ai: {
		thing: 'chores.chores',
		direct: true,
		description:
			'Marks a household chore done for its current due date and hands it to the next person in turn. Find it with chores.listChores first and send its nextDue as dueDate.',
		guidance: 'Set doneBy to the member who did it when the person says so.',
	},
	async run(uow, { id, dueDate, doneBy: requestedBy }) {
		const row = await loadChore(uow.db, id);
		const self = memberIdOf(uow.actor);
		const order = await assigneeOrder(uow, id);
		const active = await activeIds(uow.family);
		const holder = holderOf(row.assignee_id, order, active);
		// A tap kept from before the turn's owner left the family still names them.
		const named =
			requestedBy === row.assignee_id && requestedBy && !active.has(requestedBy)
				? undefined
				: requestedBy;
		// Without a named person, the turn's owner is credited (so turns and "least done" stay fair
		// when someone else taps); a chore anyone may do goes to the one who tapped.
		const doneBy = named ?? holder ?? self;
		if (!doneBy) throw new FamosError('bad_request', 'Say who did it');
		if (!uow.can(CHORES_EDIT)) {
			// Own turn, or a chore anyone may do; doing it for someone else needs edit. A caller
			// without a self of its own (the system holds every capability, so it never gets here)
			// has no turn.
			if (doneBy !== self || (holder !== null && holder !== self))
				throw new FamosError('forbidden', 'It is not your turn');
		}
		const { timeZone } = await uow.family.settings();
		const now = uow.clock.now();
		const today = todayIn(timeZone, now);
		const t = tables(uow.db);
		const taken = await t
			.selectFrom('chores_completions')
			.select('id')
			.where('chore_id', '=', id)
			.where('due_date', '=', dueDate)
			.where('undone_at', 'is', null)
			.executeTakeFirst();
		// A stale tap (already done, or the date moved on) changes nothing, and says so.
		if (taken || row.next_due !== dueDate)
			return {
				chore: await choreView(uow.db, uow.family, row, today),
				completion: null,
				reason: taken ? ('already_done' as const) : ('stale' as const),
			};
		await assertActiveMembers(uow, [doneBy], 'doneBy');

		const completion = {
			id: uow.ids.next('chore_done'),
			chore_id: id,
			member_id: doneBy,
			due_date: dueDate,
			prev_assignee_id: holder ?? row.assignee_id,
			moved_from: row.moved_from,
			done_at: now,
			undone_at: null,
		};
		await t.insertInto('chores_completions').values(completion).execute();

		const recurrence = parseRecurrence(row);
		const nextDue = dueAfterDone(recurrence, row.start_date, dueDate, today, row.moved_from);
		let assignee = row.assignee_id;
		const turns = order.filter((m) => active.has(m));
		// With everyone listed gone the stored turn waits for them.
		if (nextDue && (turns.length > 0 || order.length === 0)) {
			const recent = await t
				.selectFrom('chores_completions')
				.select(['member_id', ({ fn }) => fn.countAll<number>().as('n')])
				.where('chore_id', '=', id)
				.where('undone_at', 'is', null)
				.where('done_at', '>=', now - LEAST_DONE_DAYS * DAY_MS)
				.groupBy('member_id')
				.execute();
			assignee = nextAssignee({
				rotation: row.rotation,
				order: turns,
				current: holder,
				doneBy,
				counts: new Map(recent.map((r) => [r.member_id, Number(r.n)])),
			});
		}
		await t
			.updateTable('chores_chores')
			.set({ next_due: nextDue, moved_from: null, assignee_id: assignee, updated_at: now })
			.where('id', '=', id)
			.execute();
		await scheduleReminder(uow, id);
		// What the chore earns waits for approval (or is given at once by someone who may).
		if (row.points && (await rewardsOn(uow.db))) {
			const collector = await t
				.selectFrom('chores_collectors')
				.select('member_id')
				.where('member_id', '=', doneBy)
				.executeTakeFirst();
			if (collector)
				await uow.enqueue(
					'chores.proposePoints',
					{
						completionId: completion.id,
						memberId: doneBy,
						tappedBy: self ?? doneBy,
						points: row.points,
						title: row.title,
						// A tick an AI suggested earns points only once someone decides them too.
						...(uow.proposer.kind === 'ai' && { askFirst: true }),
					},
					{ dedupeKey: `chores.proposePoints:${completion.id}` },
				);
		}
		uow.emit(choresChanged, { choreId: id });
		return {
			chore: await choreView(uow.db, uow.family, await loadChore(uow.db, id), today),
			completion: {
				id: completion.id as Completion['id'],
				choreId: id,
				memberId: doneBy,
				dueDate,
				doneAt: now,
			},
		};
	},
});

export const undoDone = defineAction({
	id: 'chores.undoDone',
	draftTitle: 'chores:draft_title_undo_done',
	ai: { agentsOnly: true, thing: 'chores.chores', description: 'Undo a completion' },
	expose: api.undoCompletion,
	offline: true,
	title: 'Undo a completion',
	description:
		'Takes the latest completion of a chore back: the due date and whose turn it was return. Your own completion can be undone the same day.',
	input: UndoDoneSchema,
	output: ChoreSchema,
	// The chore the completion belongs to.
	async subject(ctx, { completionId }) {
		const row = await tables(ctx.db)
			.selectFrom('chores_completions')
			.innerJoin('chores_chores', 'chores_chores.id', 'chores_completions.chore_id')
			.select('chores_chores.title')
			.where('chores_completions.id', '=', completionId)
			.executeTakeFirst();
		return row?.title ?? null;
	},
	requires: choresUse.id,
	async run(uow, { completionId }) {
		const t = tables(uow.db);
		const done = await t
			.selectFrom('chores_completions')
			.selectAll()
			.where('id', '=', completionId)
			.executeTakeFirst();
		if (!done) throw new FamosError('not_found', 'Completion not found');
		const { timeZone } = await uow.family.settings();
		const now = uow.clock.now();
		const today = todayIn(timeZone, now);
		if (!uow.can(CHORES_EDIT)) {
			const own =
				done.member_id === memberIdOf(uow.actor) && todayIn(timeZone, done.done_at) === today;
			if (!own)
				throw new FamosError('forbidden', 'Only your own completion of today can be undone');
		}
		const row = await loadChore(uow.db, done.chore_id);
		if (done.undone_at !== null) return choreView(uow.db, uow.family, row, today);

		const newer = await t
			.selectFrom('chores_completions')
			.select('id')
			.where('chore_id', '=', done.chore_id)
			.where('undone_at', 'is', null)
			.where('id', '!=', done.id)
			.where((eb) =>
				eb.or([
					eb('done_at', '>', done.done_at),
					eb.and([eb('done_at', '=', done.done_at), eb('id', '>', done.id)]),
				]),
			)
			.executeTakeFirst();
		if (newer) throw new FamosError('conflict', 'A newer completion exists; undo that one first');

		await t
			.updateTable('chores_completions')
			.set({ undone_at: now })
			.where('id', '=', done.id)
			.execute();
		const order = await assigneeOrder(uow, done.chore_id);
		const assignee =
			done.prev_assignee_id && order.includes(done.prev_assignee_id)
				? done.prev_assignee_id
				: (order[0] ?? null);
		await t
			.updateTable('chores_chores')
			.set({
				next_due: done.due_date,
				moved_from: done.moved_from,
				assignee_id: assignee,
				updated_at: now,
			})
			.where('id', '=', done.chore_id)
			.execute();
		await scheduleReminder(uow, done.chore_id);
		// Points that waited are withdrawn; points already given are taken back.
		await uow.rejectDraftsOf({ kind: 'chores', id: done.id });
		await reverseCredit(uow, done.id);
		uow.emit(choresChanged, { choreId: done.chore_id });
		return choreView(uow.db, uow.family, await loadChore(uow.db, done.chore_id), today);
	},
});

const MAX_CHORES = 60;

/** Read tool for the assistant: who's turn is it. No history. */
export const listChores = defineAction({
	id: 'chores.listChores',
	title: 'Chores, for the AI',
	input: z.object({
		assignee: z
			.string()
			.optional()
			.describe('Only chores that are this member’s turn (their handle)'),
	}),
	output: z.object({
		today: z.string(),
		chores: z.array(
			z.object({
				id: z.string(),
				title: z.string(),
				nextDue: z.string().nullable().describe('Null when a one-off chore is done'),
				overdue: z.boolean(),
				assigneeId: z.string().nullable().describe('Whose turn it is; null means anyone'),
				assigneeIds: z.array(z.string()).describe('The people in turn order'),
				rotation: z.string(),
				repeats: z.boolean(),
			}),
		),
		truncated: z.boolean(),
	}),
	readOnly: true,
	requires: choresView.id,
	ai: {
		thing: 'chores.chores',
		label: 'chores:agent_read_chores',
		description:
			'Lists the household chores with whose turn it is and when each is due next, soonest first. Use it for "whose turn is the dishes?", "what chores do I have this week?" or when sharing chores out fairly.',
	},
	async run(uow, { assignee }) {
		const { timeZone } = await uow.family.settings();
		const today = todayIn(timeZone, uow.clock.now());
		const query = tables(uow.db)
			.selectFrom('chores_chores')
			.selectAll()
			.where('archived_at', 'is', null)
			.where('next_due', 'is not', null);
		let theirs: string | undefined;
		if (assignee) {
			// Models send a person's name as often as their handle; a name that fits nobody is
			// refused, as an empty list would read as "no chores".
			const members = await uow.family.members();
			const { locale } = await uow.family.settings();
			const said = members.some((m) => m.id === assignee)
				? [assignee]
				: resolvePeople({ people: [assignee] }, { members, sharer: null, text: null, locale }).ids;
			if (said.length !== 1)
				throw new FamosError(
					'bad_request',
					'That names nobody in the family, or more than one person: use their reference from the family list',
				);
			theirs = said[0];
		}
		const rows = await query.orderBy('next_due').orderBy('title').execute();
		// Whose turn it is takes who is still in the family, so it is filtered here, not in SQL.
		const found = (await choreViews(uow.db, uow.family, rows, today)).filter(
			(c) => theirs === undefined || c.assigneeId === theirs,
		);
		const chores = found.slice(0, MAX_CHORES);
		return {
			today,
			chores: chores.map((c) => ({
				id: c.id,
				title: c.title,
				nextDue: c.nextDue,
				overdue: c.overdue,
				assigneeId: c.assigneeId,
				assigneeIds: c.assigneeIds,
				rotation: c.rotation,
				repeats: c.recurrence !== null,
			})),
			truncated: found.length > MAX_CHORES,
		};
	},
});

const RECENT_DONE_DAYS = 14;
const MAX_RECENT_DONE = 40;

/** The completions an outside agent may take back: who did what, and the handle `undoDone` takes. */
export const recentDone = defineAction({
	id: 'chores.recentDone',
	title: 'Recently done chores, for the AI',
	input: z.object({}),
	output: z.object({
		done: z.array(
			z.object({
				completionId: CompletionIdSchema,
				choreTitle: z.string(),
				doneBy: MemberIdSchema,
				dueDate: z.string().describe('The due date it completed'),
				doneAt: z.number(),
			}),
		),
	}),
	readOnly: true,
	requires: choresView.id,
	ai: {
		thing: 'chores.chores',
		label: 'chores:agent_read_recent_done',
		agentsOnly: true,
		description:
			'Lists the chores ticked off in the last two weeks, newest first, with who did each and the handle undoDone takes. Use it to find a completion before taking it back.',
	},
	async run(uow) {
		const since = uow.clock.now() - RECENT_DONE_DAYS * DAY_MS;
		const rows = await tables(uow.db)
			.selectFrom('chores_completions')
			.innerJoin('chores_chores', 'chores_chores.id', 'chores_completions.chore_id')
			.select([
				'chores_completions.id',
				'chores_completions.member_id',
				'chores_completions.due_date',
				'chores_completions.done_at',
				'chores_chores.title',
			])
			.where('chores_completions.undone_at', 'is', null)
			.where('chores_completions.done_at', '>=', since)
			.orderBy('chores_completions.done_at', 'desc')
			.limit(MAX_RECENT_DONE)
			.execute();
		return {
			done: rows.map((r) => ({
				completionId: CompletionIdSchema.parse(r.id),
				choreTitle: r.title,
				doneBy: MemberIdSchema.parse(r.member_id),
				dueDate: r.due_date,
				doneAt: r.done_at,
			})),
		};
	},
});

export const listAllChores = defineRoute({
	method: 'get',
	path: '/chores',
	operationId: 'chores.listAllChores',
	expose: api.listChores,
	summary: 'The chores with whose turn it is, soonest first; a finished one-off stays for a week',
	requires: choresView.id,
	response: z.array(ChoreSchema),
	async handle(ctx) {
		const { timeZone } = await ctx.family.settings();
		const now = ctx.clock.now();
		const rows = await tables(ctx.db)
			.selectFrom('chores_chores')
			.selectAll()
			.where('archived_at', 'is', null)
			.execute();
		const chores = await choreViews(ctx.db, ctx.family, rows, todayIn(timeZone, now));
		return chores
			.filter(
				(c) =>
					c.nextDue !== null || (c.lastDone !== null && c.lastDone.doneAt >= now - DONE_VISIBLE_MS),
			)
			.toSorted(
				(a, b) =>
					Number(a.nextDue === null) - Number(b.nextDue === null) ||
					(a.nextDue ?? '').localeCompare(b.nextDue ?? '') ||
					a.title.localeCompare(b.title) ||
					a.id.localeCompare(b.id),
			);
	},
});

export const getChore = defineRoute({
	method: 'get',
	path: '/chores/{choreId}',
	operationId: 'chores.getChore',
	expose: api.getChore,
	summary: 'One chore with who did it lately',
	requires: choresView.id,
	params: z.object({ choreId: ChoreIdSchema }),
	response: ChoreDetailSchema,
	async handle(ctx, { params }) {
		const row = await loadChore(ctx.db, params.choreId);
		const { timeZone } = await ctx.family.settings();
		const chore: Chore = await choreView(
			ctx.db,
			ctx.family,
			row,
			todayIn(timeZone, ctx.clock.now()),
		);
		const history = await tables(ctx.db)
			.selectFrom('chores_completions')
			.selectAll()
			.where('chore_id', '=', row.id)
			.orderBy('done_at', 'desc')
			.orderBy('id', 'desc')
			.limit(HISTORY)
			.execute();
		return {
			...chore,
			history: history.map((h) => ({
				id: h.id as Completion['id'],
				choreId: h.chore_id as Completion['choreId'],
				memberId: h.member_id,
				dueDate: h.due_date,
				doneAt: h.done_at,
				undoneAt: h.undone_at,
			})),
		};
	},
});
