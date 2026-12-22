import type { TestKernel } from '@famos/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Chore, MarkDoneResult, TodayChores } from '../src/contract/index.ts';
import { holderOf } from '../src/server/rotation.ts';
import { applied, at, createKernel, type Person, person } from './support.ts';

let k: TestKernel;
let channel: Awaited<ReturnType<typeof createKernel>>['channel'];
let ayse: Person; // admin
let bora: Person; // member
let cem: Person; // member
let elif: Person; // supervised: no chores.edit

beforeEach(async () => {
	({ k, channel } = await createKernel());
	ayse = await person(k, 'admin', 'Ayşe');
	bora = await person(k, 'member', 'Bora');
	cem = await person(k, 'member', 'Cem');
	elif = await person(k, 'supervised', 'Elif');
});
afterEach(() => k.close());

const TODAY = '2026-10-06';
const DAILY = { freq: 'daily', interval: 1 };
const create = (assignees: Person[], input: Record<string, unknown> = {}) =>
	applied<Chore>(
		k,
		'chores.createChore',
		{
			title: 'Dishes',
			startDate: TODAY,
			recurrence: DAILY,
			rotation: 'round_robin',
			assigneeIds: assignees.map((p) => p.id),
			...input,
		},
		ayse.actor,
	);
const remove = (p: Person) => applied(k, 'core.archiveMember', { memberId: p.id }, ayse.actor);
const get = async (id: string): Promise<Chore> =>
	((await k.route('chores.listAllChores').call()) as Chore[]).find((c) => c.id === id) as Chore;
const tick = (c: Chore, by: Person, extra: Record<string, unknown> = {}) =>
	applied<MarkDoneResult>(
		k,
		'chores.markDone',
		{ id: c.id, dueDate: c.nextDue, ...extra },
		by.actor,
	);

it('holderOf skips to the next in turn who is still there', () => {
	const order = ['a', 'b', 'c'];
	expect(holderOf('b', order, new Set(['a', 'b']))).toBe('b');
	expect(holderOf('b', order, new Set(['a', 'c']))).toBe('c');
	expect(holderOf('c', order, new Set(['a', 'b']))).toBe('a');
	expect(holderOf('b', order, new Set())).toBeNull();
	expect(holderOf(null, order, new Set(order))).toBeNull();
});

describe('a person removed from the family', () => {
	it.each(['fixed', 'round_robin', 'least_done'])(
		'is skipped by a %s rotation, and the waiting chore can be done',
		async (rotation) => {
			const c = await create([bora, elif, cem], { rotation });
			await remove(bora);
			const waiting = await get(c.id);
			expect(waiting.assigneeId).toBe(elif.id);
			expect(waiting.assigneeIds).toEqual([elif.id, cem.id]);
			// Without the right to edit, and without any change to the chore.
			const result = await tick(waiting, elif);
			expect(result.completion?.memberId).toBe(elif.id);
			for (let turn = result.chore, i = 0; i < 3; i++) {
				expect([elif.id, cem.id]).toContain(turn.assigneeId);
				k.clock.set(at(turn.nextDue as string, '10:00'));
				turn = (await tick(turn, ayse)).chore;
			}
		},
	);

	it('counts a tap kept from before for whoever stands in', async () => {
		const c = await create([bora, cem]);
		await remove(bora);
		const result = await tick(c, ayse, { doneBy: bora.id });
		expect(result.completion?.memberId).toBe(cem.id);
	});

	it('gives the turn back on undo to whoever stood in', async () => {
		const c = await create([bora, elif, cem]);
		await remove(bora);
		const result = await tick(c, elif);
		await applied(k, 'chores.undoDone', { completionId: result.completion?.id }, elif.actor);
		expect(await get(c.id)).toMatchObject({ nextDue: TODAY, assigneeId: elif.id });
	});

	it('leaves the chore to anyone when nobody listed is left', async () => {
		const c = await create([bora]);
		await remove(bora);
		expect(await get(c.id)).toMatchObject({ assigneeId: null, assigneeIds: [] });
		const result = await tick(c, elif);
		expect(result.completion?.memberId).toBe(elif.id);
		expect(result.chore.assigneeId).toBeNull();
	});

	it('shows the stand-in in the AI read, its filter and the rings', async () => {
		const c = await create([bora, cem]);
		await remove(bora);
		const read = await applied<{ chores: { id: string; assigneeId: string | null }[] }>(
			k,
			'chores.listChores',
			{ assignee: cem.id },
			ayse.actor,
		);
		expect(read.chores).toEqual([expect.objectContaining({ id: c.id, assigneeId: cem.id })]);
		expect(await applied<TodayChores[]>(k, 'chores.todayByMember', {}, ayse.actor)).toEqual([
			{ memberId: cem.id, done: 0, total: 1 },
		]);
	});

	it('reminds the stand-in, by the reminder planned before', async () => {
		await create([bora, cem], { startDate: '2026-10-08' });
		await remove(bora);
		k.clock.set(at('2026-10-08', '09:00'));
		await k.worker.drain();
		const told = channel.sent.filter((s) => s.message.title.includes('chore_due_title'));
		expect(told.map((s) => s.memberId)).toEqual([cem.id]);
	});

	it('does not stop the list of people being saved, and an undo still works', async () => {
		const c = await create([bora, cem]);
		await remove(bora);
		// A form opened before the removal still lists them.
		const saved = await applied<{ previousAssigneeIds: string[]; chore: Chore }>(
			k,
			'chores.setAssignees',
			{ id: c.id, memberIds: [bora.id, cem.id, elif.id] },
			ayse.actor,
		);
		expect(saved.chore).toMatchObject({ assigneeId: cem.id, assigneeIds: [cem.id, elif.id] });
		expect(saved.previousAssigneeIds).toEqual([cem.id]);
		await applied(
			k,
			'chores.setAssignees',
			{ id: c.id, memberIds: saved.previousAssigneeIds },
			ayse.actor,
		);
		expect((await get(c.id)).assigneeIds).toEqual([cem.id]);
	});

	it('cannot be added, nor can someone unknown', async () => {
		const c = await create([cem]);
		await remove(bora);
		for (const id of [bora.id, k.ctx.ids.next('member')])
			await expect(
				k.runner.invoke('chores.setAssignees', { id: c.id, memberIds: [id] }, ayse.actor),
			).rejects.toMatchObject({ code: 'bad_request' });
	});

	it('keeps the chosen rotation when the form offered none', async () => {
		const c = await create([bora, cem]);
		await remove(bora);
		await applied(
			k,
			'chores.updateChore',
			{
				id: c.id,
				chore: {
					title: 'Wash up',
					notes: null,
					startDate: TODAY,
					recurrence: DAILY,
					rotation: 'fixed',
				},
			},
			ayse.actor,
		);
		expect((await get(c.id)).rotation).toBe('round_robin');
	});
});

it('a removed member who collects points or may take a reward does not block saving either', async () => {
	await applied(k, 'chores.setCollectors', { memberIds: [bora.id, cem.id] }, ayse.actor);
	const reward = { title: 'Cinema', points: 20, memberIds: [bora.id, cem.id] };
	const { id } = await applied<{ id: string }>(k, 'chores.createReward', reward, ayse.actor);
	await remove(bora);
	await applied(k, 'chores.setCollectors', { memberIds: [bora.id, cem.id, elif.id] }, ayse.actor);
	await applied(
		k,
		'chores.updateReward',
		{ id, reward: { ...reward, title: 'Cinema night', notes: null } },
		ayse.actor,
	);
	await applied(k, 'chores.setCollectors', { memberIds: [cem.id] }, ayse.actor);
	await expect(
		applied(k, 'chores.setCollectors', { memberIds: [bora.id, cem.id] }, ayse.actor),
	).rejects.toThrow();
});
