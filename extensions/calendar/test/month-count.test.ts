import { describe, expect, it } from 'vitest';
import type { Occurrence } from '../src/contract/index.ts';
import { countedDays, countOn } from '../src/web/board.ts';

const allDay = (startDate: string, endDate = startDate) =>
	({ allDay: true, startDate, endDate, start: null, end: null }) as Occurrence;

describe('the count under the calendar title', () => {
	const items = [
		allDay('2026-12-31'),
		allDay('2027-01-02'),
		allDay('2027-01-20', '2027-01-22'),
		allDay('2027-02-01'),
	];

	it('speaks of the shown month in the month view, not of this week', () => {
		const days = countedDays(true, '2027-01-15', '2027-01-02', 1);
		expect([days[0], days.at(-1), days.length]).toEqual(['2027-01-01', '2027-01-31', 31]);
		expect(countOn(items, days, 'Europe/Istanbul')).toBe(2);
	});

	it("speaks of today's week otherwise", () => {
		const days = countedDays(false, '2027-01-20', '2027-01-02', 1);
		expect([days[0], days.at(-1)]).toEqual(['2026-12-28', '2027-01-03']);
		expect(countOn(items, days, 'Europe/Istanbul')).toBe(2);
	});
});
