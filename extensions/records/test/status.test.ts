import { describe, expect, it } from 'vitest';
import { nextDue } from '../src/contract/next-due.ts';
import type { RecordsT } from '../src/web/i18n.ts';
import { dueLabel, dueStatus, howFar, shortDate, stillMatters } from '../src/web/status.ts';

const t = ((key: string, params?: Record<string, unknown>) =>
	params ? `${key} ${JSON.stringify(params)}` : key) as unknown as RecordsT;
const TODAY = '2026-10-11';
const duty = (dueDate: string) => ({ dueDate, leadDays: 30, lapses: false });
const warranty = (dueDate: string) => ({ dueDate, leadDays: 30, lapses: true });

describe('dueStatus', () => {
	it('makes a past duty overdue but a past lapsing date only ended', () => {
		expect(dueStatus(duty('2025-04-12'), TODAY)).toBe('overdue');
		expect(dueStatus(warranty('2025-04-12'), TODAY)).toBe('ended');
		expect(dueStatus(warranty('2026-10-10'), TODAY)).toBe('ended');
	});

	it('treats a lapsing date on or before its day like any other date', () => {
		expect(dueStatus(warranty(TODAY), TODAY)).toBe('soon');
		expect(dueStatus(warranty('2026-10-23'), TODAY)).toBe('soon');
		expect(dueStatus(warranty('2027-01-01'), TODAY)).toBe('ok');
	});

	it('keeps late duties and coming dates in the lists, not ended ones', () => {
		expect(stillMatters(duty('2025-04-12'), TODAY)).toBe(true);
		expect(stillMatters(warranty(TODAY), TODAY)).toBe(true);
		expect(stillMatters(warranty('2026-10-10'), TODAY)).toBe(false);
	});
});

describe('dueLabel', () => {
	it('says when a lapsing date ended instead of how late it is', () => {
		expect(dueLabel(warranty('2025-04-12'), TODAY, t, 'en-GB')).toBe(
			'ended_on {"date":"12 Apr 2025"}',
		);
		expect(dueLabel(duty('2025-04-12'), TODAY, t, 'en-GB')).toBe(
			'overdue_days {"count":547,"date":"12 Apr 2025"}',
		);
	});

	it('counts the days to a coming lapsing date', () => {
		expect(dueLabel(warranty('2026-10-23'), TODAY, t, 'en-GB')).toBe(
			'due_in_days {"count":12,"date":"23 Oct 2026"}',
		);
		expect(dueLabel(warranty(TODAY), TODAY, t, 'en-GB')).toBe('due_today');
	});
});

describe('howFar', () => {
	it('counts in days, then months, then years', () => {
		expect(howFar(13, 'en')).toBe('13 days');
		expect(howFar(90, 'en')).toBe('90 days');
		expect(howFar(130, 'en')).toBe('4 months');
		expect(howFar(800, 'en')).toBe('2 years');
	});
});

describe('shortDate', () => {
	it('says the year only when it is not this one', () => {
		expect(shortDate('2026-11-05', TODAY, 'en-GB')).toBe('5 November');
		expect(shortDate('2027-01-05', TODAY, 'en-GB')).toBe('5 January 2027');
		expect(shortDate('2026-11-05', TODAY, 'en-GB', true)).toContain('Thursday');
	});
});

describe('nextDue', () => {
	const upcoming = [
		{ recordId: 'a', title: 'Rabies vaccine', dueDate: '2026-10-09' },
		{ recordId: 'b', title: 'Inspection', dueDate: TODAY },
		{ recordId: 'b', title: 'Insurance', dueDate: '2026-12-01' },
		{ recordId: 'c', title: 'Service', dueDate: '2026-10-12' },
		{ recordId: 'd', title: 'Tyres', dueDate: '2026-10-21' },
	];

	it("takes the record's soonest duty and says how near it is", () => {
		expect(nextDue(upcoming, 'a', TODAY)?.key).toBe('records:line_overdue');
		expect(nextDue(upcoming, 'b', TODAY)).toEqual({
			key: 'records:line_today',
			title: 'Inspection',
			count: 0,
		});
		expect(nextDue(upcoming, 'c', TODAY)?.key).toBe('records:line_tomorrow');
		expect(nextDue(upcoming, 'd', TODAY)).toMatchObject({ key: 'records:line_days', count: 10 });
		expect(nextDue(upcoming, 'e', TODAY)).toBeNull();
	});
});
