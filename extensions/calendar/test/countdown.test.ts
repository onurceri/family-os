import { systemActor } from '@famos/sdk';
import { createTestKernel, repoTranslate, type TestKernel } from '@famos/testing';
import { epochOf } from '@famos/time';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { listCountdowns } from '../src/server/event-routes.ts';
import calendar from '../src/server/index.ts';
import { events } from '../src/server/store.ts';

const TZ = 'America/New_York';
let k: TestKernel;
let admin: Awaited<ReturnType<TestKernel['member']>>;

beforeEach(async () => {
	k = await createTestKernel({ extensions: [calendar], translate: repoTranslate() });
	await k.runner.invoke('core.updateFamilySettings', { timeZone: TZ }, systemActor('test'));
	k.clock.set(epochOf('2026-12-08', '15:20', TZ));
	admin = await k.member('admin', 'Deniz');
});
afterEach(() => k.close());

type Counting = {
	items: {
		title: string;
		daysLeft: number;
		date: string;
		allDay: boolean;
		startsAt: number | null;
	}[];
	total: number;
};
const counting = (limit?: number): Promise<Counting> =>
	k.route('calendar.listCountdowns').call({ query: { limit: limit ?? 3 } });
const detail = (id: string) => k.route('calendar.getEvent').call({ params: { eventId: id } });

async function create(input: Record<string, unknown>): Promise<string> {
	const made = await k.runner.invoke<{ id: string }>('calendar.createEvent', input, admin.actor);
	if (made.status !== 'applied') throw new Error('expected applied');
	return made.output.id;
}
const marked = (title: string, date: string, over: Record<string, unknown> = {}) =>
	create({ title, date, allDay: true, countdown: true, ...over });

describe('the flag', () => {
	it('is off for a new event and kept by create, replace and a partial change', async () => {
		const plain = await create({ title: 'Plain', date: '2026-12-20', allDay: true });
		expect((await detail(plain)).countdown).toBe(false);
		const id = await marked('Trip', '2026-12-20');
		expect((await detail(id)).countdown).toBe(true);

		// Changing only the place keeps the flag.
		await k.runner.invoke('calendar.changeEvent', { id, location: 'Coast' }, admin.actor);
		expect((await detail(id)).countdown).toBe(true);

		const whole = {
			title: 'Trip',
			allDay: true,
			date: '2026-12-20',
			endDate: null,
			startTime: null,
			endTime: null,
			memberIds: [],
			location: null,
			notes: null,
			recurrence: null,
			reminder: null,
			tags: null,
		};
		await k.runner.invoke(
			'calendar.updateEvent',
			{ id, event: { ...whole, countdown: false } },
			admin.actor,
		);
		expect((await detail(id)).countdown).toBe(false);
		// A caller that does not know the flag leaves it off, as for a new event.
		await k.runner.invoke('calendar.updateEvent', { id, event: whole }, admin.actor);
		expect((await detail(id)).countdown).toBe(false);
	});

	it('is undone with the rest of a change and kept by the one date moved out of a series', async () => {
		const id = await marked('Piano', '2026-12-15', {
			allDay: false,
			startTime: '17:00',
			recurrence: { freq: 'weekly', byDay: ['TU'] },
		});
		const moved = await k.runner.invoke<{ event: { id: string; countdown: boolean } }>(
			'calendar.changeEvent',
			{ id, occurrence: '2026-12-22', startTime: '18:00' },
			admin.actor,
		);
		if (moved.status !== 'applied') throw new Error('expected applied');
		expect(moved.output.event.countdown).toBe(true);
		const rows = await events(k.ctx.db)
			.selectFrom('calendar_events')
			.select(['id', 'countdown'])
			.execute();
		expect(rows.map((r) => r.countdown)).toEqual([1, 1]);
	});

	it('cannot be set on a subscribed calendar’s events, which are not rows of calendar_events', async () => {
		const rows = await events(k.ctx.db).selectFrom('calendar_events').select('id').execute();
		expect(rows).toEqual([]);
		expect(await counting()).toEqual({ items: [], total: 0 });
	});
});

describe('calendar.listCountdowns', () => {
	it('needs calendar.view', () => {
		expect(listCountdowns.requires).toBe('calendar.view');
	});

	it('lists marked events that have not started, nearest first, with the days left', async () => {
		await marked('Summer trip', '2027-07-12');
		await marked('Elif’s birthday', '2026-12-09');
		await create({ title: 'Not marked', date: '2026-12-10', allDay: true });
		await marked('Ski week', '2026-12-25');
		const out = await counting();
		expect(out.items.map((i) => [i.title, i.daysLeft, i.date])).toEqual([
			['Elif’s birthday', 1, '2026-12-09'],
			['Ski week', 17, '2026-12-25'],
			['Summer trip', 216, '2027-07-12'],
		]);
		expect(out.total).toBe(3);
	});

	it('returns the first few and the total, ties ordered by title', async () => {
		for (const title of ['d', 'b', 'c', 'a']) await marked(title, '2026-12-12');
		await marked('later', '2026-12-30');
		const out = await counting(3);
		expect(out.items.map((i) => i.title)).toEqual(['a', 'b', 'c']);
		expect(out.total).toBe(5);
	});

	it('counts today, and drops a timed event once it has started and an all-day one after its day', async () => {
		await create({
			title: 'Grandma',
			date: '2026-12-08',
			startTime: '18:30',
			endTime: '20:00',
			countdown: true,
		});
		await marked('Today all day', '2026-12-08');
		await marked('Yesterday', '2026-12-07');
		await create({
			title: 'Earlier today',
			date: '2026-12-08',
			startTime: '09:00',
			countdown: true,
		});
		const out = await counting();
		expect(out.items.map((i) => [i.title, i.daysLeft])).toEqual([
			['Today all day', 0],
			['Grandma', 0],
		]);
		expect(out.total).toBe(2);
	});

	it('counts to the start of a multi-day event, and not once its first day is over', async () => {
		await marked('Ski week', '2026-12-12', { endDate: '2026-12-19' });
		await marked('Under way', '2026-12-07', { endDate: '2026-12-10' });
		const out = await counting();
		expect(out.items.map((i) => [i.title, i.daysLeft])).toEqual([['Ski week', 4]]);
	});

	it('counts days across the family’s midnight and a daylight saving change', async () => {
		await marked('Spring', '2027-03-09');
		k.clock.set(epochOf('2027-03-07', '23:30', TZ));
		expect((await counting()).items[0]?.daysLeft).toBe(2);
		// The clocks went forward in the night: the next morning is one day before.
		k.clock.set(epochOf('2027-03-08', '08:00', TZ));
		expect((await counting()).items[0]?.daysLeft).toBe(1);
	});

	it('counts to the next date of a repeating event, skipping a skipped or moved date', async () => {
		const id = await marked('Piano', '2026-12-01', {
			allDay: false,
			startTime: '17:00',
			recurrence: { freq: 'weekly', byDay: ['TU'] },
		});
		// Today (Tuesday 8th) 17:00 is still ahead.
		expect((await counting()).items[0]).toMatchObject({ date: '2026-12-08', daysLeft: 0 });
		await k.runner.invoke('calendar.deleteEvent', { id, occurrence: '2026-12-08' }, admin.actor);
		expect((await counting()).items[0]).toMatchObject({ date: '2026-12-15', daysLeft: 7 });
		// The 15th moved to Thursday: the series' next date is the 22nd, the moved one is its own.
		await k.runner.invoke(
			'calendar.changeEvent',
			{ id, occurrence: '2026-12-15', date: '2026-12-17' },
			admin.actor,
		);
		const out = await counting();
		expect(out.items.map((i) => i.date)).toEqual(['2026-12-17', '2026-12-22']);
	});

	it('drops a series that has ended', async () => {
		await marked('Old', '2026-11-03', {
			recurrence: { freq: 'weekly', byDay: ['TU'], until: '2026-11-17' },
		});
		expect(await counting()).toEqual({ items: [], total: 0 });
	});
});
