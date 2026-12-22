import { systemActor } from '@famos/sdk';
import { createTestKernel, type TestKernel } from '@famos/testing';
import { epochOf } from '@famos/time';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { taskDueDays } from '../src/server/digest.ts';
import lists from '../src/server/index.ts';
import { nextTaskDate } from '../src/server/repeat.ts';

const TZ = 'Europe/Istanbul';
let k: TestKernel;
let admin: Awaited<ReturnType<TestKernel['member']>>;

beforeEach(async () => {
	k = await createTestKernel({ extensions: [lists] });
	await k.runner.invoke('core.updateFamilySettings', { timeZone: TZ }, systemActor('test'));
	k.clock.set(epochOf('2026-10-19', '10:00', TZ));
	admin = await k.member('admin', 'Ayse');
});
afterEach(() => k.close());

type Task = { id: string; dueDate: string | null; doneAt: number | null };
const run = async <T>(id: string, input: unknown) => {
	const r = await k.runner.invoke<T>(id, input, admin.actor);
	if (r.status !== 'applied') throw new Error(`expected ${id} to be applied`);
	return r.output;
};
const add = async (dueDate: string, recurrence: Record<string, unknown>) =>
	(await run<Task>('lists.addTask', { title: 'Pay', dueDate, recurrence })).id;
const tick = (id: string) => run<Task & { completionId: string }>('lists.completeTask', { id });

const weekly = { freq: 'weekly', interval: 1, byDay: ['TU'] };
const move = (id: string, date: string) =>
	run('lists.updateTask', {
		id,
		task: {
			title: 'Pay',
			assigneeId: null,
			dueDate: date,
			dueTime: null,
			recurrence: weekly,
			notes: null,
		},
		onlyThisDate: date,
	});

describe('monthly tasks', () => {
	it('falls on a short month’s last day, counted from the start', async () => {
		const id = await add('2027-01-31', { freq: 'monthly' });
		k.clock.set(epochOf('2027-01-31', '10:00', TZ));
		expect((await tick(id)).dueDate).toBe('2027-02-28');
		expect((await tick(id)).dueDate).toBe('2027-03-31');
		expect((await tick(id)).dueDate).toBe('2027-04-30');
	});

	it('counts the interval from the start and stops after until', async () => {
		const id = await add('2026-12-31', { freq: 'monthly', interval: 2, until: '2027-03-01' });
		k.clock.set(epochOf('2026-12-31', '10:00', TZ));
		expect((await tick(id)).dueDate).toBe('2027-02-28');
		expect((await tick(id)).doneAt).not.toBeNull();
	});

	it('keeps the 31st when the interval changes on a clamped date', async () => {
		const id = await add('2027-01-31', { freq: 'monthly' });
		k.clock.set(epochOf('2027-01-31', '10:00', TZ));
		await tick(id);
		await run('lists.updateTask', {
			id,
			task: {
				title: 'Pay',
				assigneeId: null,
				dueDate: '2027-02-28',
				dueTime: null,
				recurrence: { freq: 'monthly', interval: 2 },
				notes: null,
			},
		});
		expect((await tick(id)).dueDate).toBe('2027-03-31');
	});

	it('lists the clamped days in a span, and leaves a rule with its own day to RFC 5545', () => {
		expect(
			taskDueDays(
				{
					due_date: '2027-01-31',
					rrule: 'FREQ=MONTHLY',
					rrule_start: '2027-01-31',
					replaced_date: null,
				},
				'2027-02-01',
				'2027-04-30',
				'2027-01-20',
			),
		).toEqual(['2027-02-28', '2027-03-31', '2027-04-30']);
		expect(nextTaskDate('2027-01-31', 'FREQ=MONTHLY;BYMONTHDAY=31', '2027-01-31')).toBe(
			'2027-03-31',
		);
	});
});

describe('only this one, moved earlier', () => {
	// 2026-10-20 is a Tuesday.
	it('does not give the replaced day again', async () => {
		const id = await add('2026-10-20', weekly);
		await move(id, '2026-10-19');
		expect((await tick(id)).dueDate).toBe('2026-10-27');
		expect((await tick(id)).dueDate).toBe('2026-11-03');
	});

	it('holds after moving the same turn twice', async () => {
		const id = await add('2026-10-20', weekly);
		await move(id, '2026-10-21');
		await move(id, '2026-10-19');
		expect((await tick(id)).dueDate).toBe('2026-10-27');
	});

	it('holds after Undo and ticking again', async () => {
		const id = await add('2026-10-20', weekly);
		await move(id, '2026-10-19');
		const { completionId } = await tick(id);
		expect((await run<Task>('lists.reopenTask', { id, completionId })).dueDate).toBe('2026-10-19');
		expect((await tick(id)).dueDate).toBe('2026-10-27');
	});

	it('does not preview the replaced day', () => {
		expect(
			taskDueDays(
				{
					due_date: '2026-10-19',
					rrule: 'FREQ=WEEKLY;BYDAY=TU',
					rrule_start: '2026-10-20',
					replaced_date: '2026-10-20',
				},
				'2026-10-19',
				'2026-10-28',
				'2026-10-19',
			),
		).toEqual(['2026-10-19', '2026-10-27']);
	});
});

describe('a task whose assignee was removed', () => {
	it('can still be saved and changed, but not given to an unknown member', async () => {
		const leo = await k.member('member', 'Leo');
		const { id } = await run<Task>('lists.addTask', {
			title: 'Water',
			assigneeId: leo.member.id,
		});
		await run('core.archiveMember', { memberId: leo.member.id });
		const task = {
			title: 'Water the plants',
			dueDate: null,
			dueTime: null,
			recurrence: null,
			notes: null,
		};
		await run('lists.updateTask', { id, task: { ...task, assigneeId: leo.member.id } });
		await run('lists.changeTask', { id, assigneeId: leo.member.id });
		await expect(
			k.runner.invoke(
				'lists.changeTask',
				{ id, assigneeId: 'member_00000000-0000-7000-8000-000000000099' },
				admin.actor,
			),
		).rejects.toMatchObject({ code: 'bad_request' });
	});
});
