import { describe, expect, it } from 'vitest';
import { soonestDue } from '../src/contract/next-due.ts';

const upcoming = [
	{ recordId: 'other', title: 'Passport', dueDate: '2027-01-03' },
	{ recordId: 'car', title: 'Inspection', dueDate: '2027-01-15' },
	{ recordId: 'van', title: 'Insurance', dueDate: '2027-02-01' },
];

describe('soonestDue', () => {
	it('takes the first duty of the listed records', () => {
		expect(soonestDue(upcoming, new Set(['van', 'car']), '2027-01-02')).toEqual({
			recordId: 'car',
			due: { key: 'records:line_days', title: 'Inspection', count: 13 },
		});
	});

	it('is nothing when none of them has a duty coming', () => {
		expect(soonestDue(upcoming, new Set(['bike']), '2027-01-02')).toBeNull();
	});
});
