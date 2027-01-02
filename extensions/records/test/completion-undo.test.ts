import { describe, expect, it } from 'vitest';
import { completionUndo } from '../src/web/undo.ts';

const before = {
	entryId: 'obligation_done_1',
	dueDate: '2027-01-01',
	rruleStart: '2026-01-01',
	lastDoneOn: null,
};

describe('completionUndo', () => {
	it('gives the Done message something to take back', () => {
		expect(completionUndo({ id: 'obligation_1', before })).toEqual({
			id: 'obligation_1',
			...before,
		});
	});

	it('offers nothing when completing changed nothing', () => {
		expect(completionUndo({ id: 'obligation_1', before: null })).toBeNull();
	});
});
