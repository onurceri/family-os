import { firstRepeatDate, weekdaysAfterDateChange } from '@famos/time';
import { FIELD_REASON, type FieldErrors } from '@famos/ui/forms';
import { describe, expect, it } from 'vitest';
import type { Chore } from '../src/contract/index.ts';
import catalog from '../src/messages/en.json';
import {
	asksWhichTurns,
	doneToast,
	doneToday,
	emptyChore,
	fromChore,
	fromThisTurnOn,
	onlyThisTurn,
	tickToTakeBack,
	toDetails,
	validate,
	waitingDueLabel,
} from '../src/web/form.ts';

// Every reason a form gives is a shared one or a key of this extension's catalog.
const shared = new Set<string>(Object.values(FIELD_REASON));
const known = (errors: FieldErrors) => {
	for (const [field, key] of Object.entries(errors)) {
		const own = key.startsWith('chores:') && key.slice(7) in catalog;
		expect(shared.has(key) || own, `${field}: ${key}`).toBe(true);
	}
	return errors;
};

describe('chore form reasons', () => {
	const base = () => ({ ...emptyChore('2026-10-15'), title: 'Empty the dishwasher' });

	it('says why Save is refused, field by field', () => {
		expect(validate(base())).toEqual({});
		expect(known(validate({ ...base(), title: '' }))).toEqual({ title: FIELD_REASON.title });
		expect(known(validate({ ...base(), startDate: '' })).startDate).toBe(FIELD_REASON.date);
		expect(known(validate({ ...base(), byDay: [] })).recurrence).toBe(FIELD_REASON.repeatDays);
		expect(known(validate({ ...base(), until: '2026-10-01' })).until).toBe(
			FIELD_REASON.beforeStart,
		);
	});

	it('puts a bad interval on the interval field, not on the repeat', () => {
		const daily = { ...base(), repeat: 'daily' as const };
		for (const interval of [500, 0, 2.5, Number.NaN, null as unknown as number]) {
			expect(known(validate({ ...daily, interval }))).toEqual({ interval: FIELD_REASON.interval });
		}
		expect(validate({ ...base(), repeat: 'weekly', byDay: ['MO'], interval: 53 })).toEqual({
			interval: FIELD_REASON.interval,
		});
		expect(validate({ ...daily, interval: 365 })).toEqual({});
	});
});

describe('the toast after a tick', () => {
	const t = ((key: string, options: Record<string, string> = {}) =>
		(catalog as Record<string, string>)[key]?.replace(
			/\{\{(\w+)\}\}/g,
			(_, name: string) => options[name] ?? '',
		) ?? key) as unknown as Parameters<typeof doneToast>[3];
	const today = '2026-10-15';

	it('just says done for a chore due today or before', () => {
		expect(doneToast('Walk Biscuit', today, today, t, 'en-GB')).toBe('Walk Biscuit done');
		expect(doneToast('Walk Biscuit', '2026-10-13', today, t, 'en-GB')).toBe('Walk Biscuit done');
	});

	it('names the day an early tick counted for', () => {
		expect(doneToast('Walk Biscuit', '2026-10-16', today, t, 'en-GB')).toBe(
			'Walk Biscuit done for tomorrow',
		);
		expect(doneToast('Water the plants', '2026-10-18', today, t, 'en-GB')).toBe(
			'Water the plants done for Sunday',
		);
	});
});

describe('the weekly days follow the start date', () => {
	// 2026-10-18 is a Sunday, 2026-10-20 a Tuesday, 2026-10-22 a Thursday.
	const weekly = () => ({ ...emptyChore('2026-10-18'), title: 'Bins', repeat: 'weekly' as const });
	const moveTo = (form: ReturnType<typeof weekly>, date: string) => ({
		...form,
		byDay: weekdaysAfterDateChange(form.byDay, form.startDate, date),
		startDate: date,
	});

	it('gives a new chore the weekday of the new date', () => {
		const form = weekly();
		expect(form.byDay).toEqual(['SU']);
		const moved = moveTo(form, '2026-10-20');
		expect(toDetails(moved).recurrence).toMatchObject({ freq: 'weekly', byDay: ['TU'] });
	});

	it('keeps the days that were chosen and adds the new date', () => {
		const chosen = { ...weekly(), byDay: ['TU', 'TH'] };
		expect(moveTo(chosen, '2026-10-22').byDay).toEqual(['TU', 'TH']);
		expect(moveTo(chosen, '2026-10-23').byDay).toEqual(['TU', 'TH', 'FR']);
	});
});

describe('a saved chore keeps its days when its date moves', () => {
	it('stays every Tuesday', () => {
		const saved = fromChore({
			...({} as Chore),
			title: 'Take out the bins',
			notes: null,
			startDate: '2026-10-18',
			recurrence: { freq: 'weekly', interval: 1, byDay: ['TU'] },
			assigneeIds: [],
			rotation: 'round_robin',
		});
		const byDay = weekdaysAfterDateChange(saved.byDay, saved.startDate, '2026-10-21', true);
		expect(toDetails({ ...saved, startDate: '2026-10-21', byDay }).recurrence).toMatchObject({
			freq: 'weekly',
			byDay: ['TU'],
		});
		expect(firstRepeatDate('2026-10-21', byDay)).toBe('2026-10-27');
	});
});

describe('saving a change to a saved weekly chore', () => {
	// 2026-10-18 is a Sunday, 2026-10-21 a Wednesday.
	const saved = () => ({
		...emptyChore('2026-10-18'),
		title: 'Bins',
		repeat: 'weekly' as const,
		byDay: ['TU'],
	});

	it('asks only when the date or the days moved', () => {
		expect(asksWhichTurns(saved(), saved())).toBe(false);
		expect(asksWhichTurns(saved(), { ...saved(), startDate: '2026-10-21' })).toBe(true);
		expect(asksWhichTurns(saved(), { ...saved(), byDay: ['TU', 'TH'] })).toBe(true);
		expect(
			asksWhichTurns({ ...saved(), repeat: 'none' }, { ...saved(), startDate: '2026-10-21' }),
		).toBe(false);
	});

	it('only this turn keeps the saved schedule and names the new day', () => {
		const sent = onlyThisTurn(
			saved(),
			{ ...saved(), startDate: '2026-10-21', title: 'Bins!' },
			'2026-10-19',
		);
		expect(sent.onlyThisTurnOn).toBe('2026-10-21');
		expect(sent.chore).toMatchObject({
			title: 'Bins!',
			startDate: '2026-10-18',
			recurrence: { freq: 'weekly', byDay: ['TU'] },
		});
	});

	it('this one and the ones after moves a lone weekday of the old date', () => {
		const lone = { ...saved(), byDay: ['SU'] };
		expect(
			fromThisTurnOn(lone, { ...lone, startDate: '2026-10-21' }, '2026-10-19').recurrence,
		).toMatchObject({ byDay: ['WE'] });
		expect(
			fromThisTurnOn(saved(), { ...saved(), startDate: '2026-10-21' }, '2026-10-19'),
		).toMatchObject({ startDate: '2026-10-21', recurrence: { byDay: ['TU'] } });
	});
});

describe('doneToday', () => {
	const noon = Date.parse('2026-10-15T12:00:00Z');
	const tick = { id: 'chore_done_1', memberId: 'mem_1', doneAt: noon };

	it('keeps a chore ticked today with today until its next turn is due', () => {
		expect(doneToday({ nextDue: '2026-10-16', lastDone: tick }, '2026-10-15', 'UTC')).toBe(true);
		expect(doneToday({ nextDue: null, lastDone: tick }, '2026-10-15', 'UTC')).toBe(true);
	});

	it('leaves a chore that still owes a turn, or was ticked another day', () => {
		expect(doneToday({ nextDue: '2026-10-15', lastDone: tick }, '2026-10-15', 'UTC')).toBe(false);
		expect(doneToday({ nextDue: '2026-10-17', lastDone: tick }, '2026-10-16', 'UTC')).toBe(false);
		expect(doneToday({ nextDue: '2026-10-16', lastDone: null }, '2026-10-15', 'UTC')).toBe(false);
	});

	it("counts the day in the family's time zone", () => {
		const chore = { nextDue: '2026-10-17', lastDone: tick };
		expect(doneToday(chore, '2026-10-16', 'Pacific/Auckland')).toBe(true);
	});
});

describe('taking a tick back', () => {
	const done = { id: 'c1', memberId: 'child', doneAt: Date.UTC(2027, 0, 2, 12) };
	const offered = (memberId: string, mayEdit: boolean, day = '2027-01-02') =>
		tickToTakeBack(done, { memberId, mayEdit }, day, 'UTC') !== null;

	it('is offered to the one who ticked and to whoever may change chores, that day', () => {
		expect(offered('child', false)).toBe(true);
		expect(offered('parent', true)).toBe(true);
		expect(offered('sibling', false)).toBe(false);
		expect(offered('parent', true, '2027-01-03')).toBe(false);
	});
});

describe('the day of a waiting suggestion', () => {
	const t = ((key: string) => key) as unknown as Parameters<typeof waitingDueLabel>[2];

	it('is a plain date once passed, never a number of days late', () => {
		expect(waitingDueLabel('2026-12-20', '2027-01-02', t, 'en-GB')).toBe('Sun 20 Dec');
		expect(waitingDueLabel('2027-01-01', '2027-01-02', t, 'en-GB')).toBe('Fri 1 Jan');
		expect(waitingDueLabel('2027-01-02', '2027-01-02', t, 'en-GB')).toBe('due_today');
	});
});
