import { epochOf } from '@famos/time';
import { expect, it } from 'vitest';
import { type CountdownWords, lineOf, rowsAt } from '../src/web/countdown.ts';

const TZ = 'America/New_York';
const words: CountdownWords = {
	today: 'Today',
	tomorrow: 'Tomorrow',
	unit: (n) => (n === 1 ? 'day' : 'days'),
	todayAt: (time) => `Today · ${time}`,
};
const item = (id: string, date: string, startsAt: number | null = null) => ({
	id,
	title: id,
	allDay: startsAt === null,
	date,
	startsAt,
	daysLeft: 0,
	occurrenceKey: date,
});

it('counts days again at the family midnight', () => {
	const items = [item('a', '2026-12-10')];
	const before = epochOf('2026-12-08', '23:59', TZ);
	const after = epochOf('2026-12-09', '00:01', TZ);
	expect(rowsAt(items, 1, before, TZ).rows[0]?.daysLeft).toBe(2);
	expect(rowsAt(items, 1, after, TZ).rows[0]?.daysLeft).toBe(1);
});

it('counts across a daylight saving change', () => {
	const items = [item('a', '2026-03-09')];
	// The clocks go forward on 2026-03-08: a day is 23 hours long, still one day.
	expect(rowsAt(items, 1, epochOf('2026-03-07', '12:00', TZ), TZ).rows[0]?.daysLeft).toBe(2);
	expect(rowsAt(items, 1, epochOf('2026-03-08', '12:00', TZ), TZ).rows[0]?.daysLeft).toBe(1);
});

it('drops a timed event that has started and an all-day one after its day', () => {
	const start = epochOf('2026-12-08', '18:30', TZ);
	const items = [
		item('timed', '2026-12-08', start),
		item('past', '2026-12-07'),
		item('day', '2026-12-08'),
	];
	const at = (time: string) => rowsAt(items, 3, epochOf('2026-12-08', time, TZ), TZ);
	expect(at('18:00').rows.map((r) => r.id)).toEqual(['timed', 'day']);
	expect(at('19:00').rows.map((r) => r.id)).toEqual(['day']);
});

it('shows at most three and counts the rest', () => {
	const items = ['09', '10', '11'].map((d) => item(d, `2026-12-${d}`));
	const out = rowsAt(items, 6, epochOf('2026-12-08', '12:00', TZ), TZ);
	expect(out.rows).toHaveLength(3);
	expect(out.more).toBe(3);
});

it('words the line', () => {
	const f = { timeZone: TZ, dateLocale: 'en-US', hourCycle: 'h12' as const };
	const row = (date: string, daysLeft: number, startsAt: number | null = null) => ({
		...item('x', date, startsAt),
		daysLeft,
	});
	expect(lineOf(row('2026-12-09', 1), words, f, false)).toBe(
		'day · Tomorrow, Wednesday, December 9',
	);
	expect(lineOf(row('2026-12-09', 1), words, f, true)).toBe('day · Wednesday, December 9');
	expect(lineOf(row('2026-12-25', 17), words, f, false)).toBe('days · Friday, December 25');
	expect(lineOf(row('2026-12-25', 17), words, f, true)).toBe('days · December 25');
	expect(lineOf(row('2027-07-12', 216), words, f, true)).toBe('days · July 12');
	expect(lineOf(row('2027-12-25', 382), words, f, true)).toBe('days · December 25, 2027');
	const at = epochOf('2026-12-08', '18:30', TZ);
	expect(lineOf(row('2026-12-08', 0, at), words, f, false)).toBe('Today · 6:30 PM');
});
