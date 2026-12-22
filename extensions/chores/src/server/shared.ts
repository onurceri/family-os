import { type DbExecutor, defineEvent, type FamilyReader, FamosError, selfOf } from '@famos/sdk';
import { type Chore, choreChangedPayload } from '../contract/index.ts';
import { holderOf } from './rotation.ts';
import { type ChoreRow, parseRecurrence, tables } from './store.ts';

/** Anything in chores changed (a chore, a completion): the UI reloads. */
export const choresChanged = defineEvent('chores.changed', choreChangedPayload, {
	audience: 'chores.view',
	changes: ({ choreId, op }) =>
		choreId ? [{ entity: 'chore', id: choreId, op: op ?? 'upsert' }] : [],
});

export const memberIdOf = selfOf;

export async function loadChore(db: DbExecutor, id: string): Promise<ChoreRow> {
	const row = await tables(db)
		.selectFrom('chores_chores')
		.selectAll()
		.where('id', '=', id)
		.where('archived_at', 'is', null)
		.executeTakeFirst();
	if (!row) throw new FamosError('not_found', 'Chore not found');
	return row;
}

/** The people still in the family; turns skip everyone else. */
export const activeIds = async (family: FamilyReader): Promise<Set<string>> =>
	new Set((await family.members()).map((m) => m.id));

/** The stored turn order of each of these chores. */
export async function turnOrders(
	db: DbExecutor,
	choreIds: readonly string[],
): Promise<Map<string, string[]>> {
	const order = new Map<string, string[]>();
	if (choreIds.length === 0) return order;
	const people = await tables(db)
		.selectFrom('chores_assignees')
		.select(['chore_id', 'member_id'])
		.where('chore_id', 'in', choreIds)
		.orderBy('position')
		.execute();
	for (const p of people) order.set(p.chore_id, [...(order.get(p.chore_id) ?? []), p.member_id]);
	return order;
}

/**
 * The chores as people see them: assignees in rotation order, whose turn it is (both without those
 * who left the family) and who did it last.
 */
export async function choreViews(
	db: DbExecutor,
	family: FamilyReader,
	rows: readonly ChoreRow[],
	today: string,
): Promise<Chore[]> {
	if (rows.length === 0) return [];
	const t = tables(db);
	const ids = rows.map((r) => r.id);
	const [active, order, done] = await Promise.all([
		activeIds(family),
		turnOrders(db, ids),
		t
			.selectFrom('chores_completions')
			.select(['id', 'chore_id', 'member_id', 'done_at'])
			.where('chore_id', 'in', ids)
			.where('undone_at', 'is', null)
			.orderBy('done_at', 'desc')
			.orderBy('id', 'desc')
			.execute(),
	]);
	const last = new Map<string, { id: string; memberId: string; doneAt: number }>();
	for (const d of done)
		if (!last.has(d.chore_id))
			last.set(d.chore_id, { id: d.id, memberId: d.member_id, doneAt: d.done_at });
	return rows.map((row) => ({
		id: row.id as Chore['id'],
		version: row.version,
		title: row.title,
		notes: row.notes,
		recurrence: parseRecurrence(row),
		startDate: row.start_date,
		nextDue: row.next_due,
		overdue: row.next_due !== null && row.next_due < today,
		rotation: row.rotation,
		assigneeId: holderOf(row.assignee_id, order.get(row.id) ?? [], active),
		assigneeIds: (order.get(row.id) ?? []).filter((id) => active.has(id)),
		points: row.points,
		lastDone: last.get(row.id) ?? null,
		createdAt: row.created_at,
		updatedAt: row.updated_at,
	}));
}

export async function choreView(
	db: DbExecutor,
	family: FamilyReader,
	row: ChoreRow,
	today: string,
): Promise<Chore> {
	return (await choreViews(db, family, [row], today))[0] as Chore;
}
