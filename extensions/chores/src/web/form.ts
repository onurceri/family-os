import {
	compareDates,
	daysBetween,
	formatDate,
	type RepeatChoices,
	type RepeatEdit,
	relativeDayLabel,
	repeatChoices,
	repeatEditAsks,
	todayIn,
	weekdayOf,
} from '@famos/time';
import {
	FIELD_REASON,
	type FieldErrors,
	issueErrors,
	type RepeatPreset,
	recurrenceFromFields,
	repeatFieldsFrom,
} from '@famos/ui/forms';
import {
	type Chore,
	ChoreDetailsSchema,
	MAX_CHORE_POINTS,
	type Rotation,
	type UpdateChoreInput,
} from '../contract/index.js';
import type { ChoresT } from './i18n.js';

/** The chore form as the inputs hold it. */
export interface ChoreFormValue {
	title: string;
	notes: string;
	startDate: string;
	repeat: RepeatPreset;
	byDay: string[];
	interval: number;
	until: string;
	/** The people in turn order. */
	assigneeIds: string[];
	rotation: Rotation;
	/** What it earns once approved, as typed; empty earns nothing. */
	points: string;
}

/** The typed points: a whole number, or null when empty or 0. NaN when it is not a number. */
export function pointsOf(v: Pick<ChoreFormValue, 'points'>): number | null {
	const text = v.points.trim();
	if (!text) return null;
	const n = Number(text);
	return Number.isInteger(n) && n >= 0 && n <= MAX_CHORE_POINTS ? n || null : Number.NaN;
}

export const emptyChore = (today: string): ChoreFormValue => ({
	title: '',
	notes: '',
	startDate: today,
	repeat: 'weekly',
	byDay: [weekdayOf(today)],
	interval: 1,
	until: '',
	assigneeIds: [],
	rotation: 'round_robin',
	points: '',
});

export function fromChore(chore: Chore): ChoreFormValue {
	return {
		title: chore.title,
		notes: chore.notes ?? '',
		startDate: chore.startDate,
		...repeatFieldsFrom(chore.recurrence, chore.startDate),
		assigneeIds: [...chore.assigneeIds],
		rotation: chore.rotation,
		points: chore.points ? String(chore.points) : '',
	};
}

export function toDetails(v: ChoreFormValue): UpdateChoreInput['chore'] {
	const recurrence = recurrenceFromFields(v);
	return {
		title: v.title,
		notes: v.notes.trim() || null,
		recurrence,
		startDate: v.startDate,
		rotation: v.assigneeIds.length > 1 ? v.rotation : 'fixed',
	};
}

const scheduleOf = (v: ChoreFormValue): RepeatEdit => ({
	repeat: v.repeat,
	date: v.startDate,
	byDay: v.byDay,
});

/** Whether saving the change of a saved chore must ask: only this turn, or this one and the ones after. */
export const asksWhichTurns = (saved: ChoreFormValue, form: ChoreFormValue): boolean =>
	repeatEditAsks(scheduleOf(saved), scheduleOf(form));

/** What each answer does to a saved chore, `today` being where "only this turn" looks for the next day of new days. */
export const turnChoices = (
	saved: ChoreFormValue,
	form: ChoreFormValue,
	today: string,
): RepeatChoices => repeatChoices(scheduleOf(saved), scheduleOf(form), today);

/** Only this turn moves: the saved schedule stays, the rest of the form is saved. */
export function onlyThisTurn(
	saved: ChoreFormValue,
	form: ChoreFormValue,
	today: string,
): Omit<UpdateChoreInput, 'id'> {
	const { startDate, repeat, byDay, interval, until } = saved;
	return {
		chore: toDetails({ ...form, startDate, repeat, byDay, interval, until }),
		onlyThisTurnOn: turnChoices(saved, form, today).onlyDate,
	};
}

/** This turn and the ones after: the form as it is, a lone weekday following the new date. */
export const fromThisTurnOn = (
	saved: ChoreFormValue,
	form: ChoreFormValue,
	today: string,
): UpdateChoreInput['chore'] => toDetails({ ...form, byDay: turnChoices(saved, form, today).days });

/** Why each field is refused (a translation key per field), the schema's checks included. */
export function validate(v: ChoreFormValue): FieldErrors {
	const errors: FieldErrors = {};
	if (!v.title.trim()) errors.title = FIELD_REASON.title;
	if (!v.startDate) errors.startDate = FIELD_REASON.date;
	if (v.repeat === 'custom') errors.recurrence = FIELD_REASON.repeat;
	if (v.repeat === 'weekly' && v.byDay.length === 0) errors.recurrence = FIELD_REASON.repeatDays;
	if (Number.isNaN(pointsOf(v))) errors.points = FIELD_REASON.check;
	if (v.until && v.startDate && v.until < v.startDate) errors.until = FIELD_REASON.beforeStart;
	const result = ChoreDetailsSchema.safeParse(toDetails(v));
	if (!result.success) issueErrors(errors, result.error.issues);
	return errors;
}

/** "Today", "Tomorrow", "3 days overdue", "Fri 9 Oct". */
export function dueLabel(
	nextDue: string | null,
	today: string,
	t: ChoresT,
	locale: string,
): string {
	if (!nextDue) return t('done');
	return relativeDayLabel(nextDue, today, locale, {
		overdue: (count) => t('overdue_days', { count }),
		yesterday: t('due_yesterday'),
		today: t('due_today'),
		tomorrow: t('due_tomorrow'),
	});
}

/** The day a suggestion waiting for approval would first be due: nobody is late with it yet. */
export const waitingDueLabel = (
	startDate: string,
	today: string,
	t: ChoresT,
	locale: string,
): string =>
	compareDates(startDate, today) < 0
		? formatDate(startDate, locale, { weekday: 'short', day: 'numeric', month: 'short' })
		: dueLabel(startDate, today, t, locale);

/**
 * The chore's latest tick, when it is of today and the viewer may take it back: their own, or
 * anyone's for a person who may change chores.
 */
export function tickToTakeBack(
	lastDone: Chore['lastDone'],
	viewer: { memberId: string | null; mayEdit: boolean },
	today: string,
	timeZone: string,
): Chore['lastDone'] {
	if (!lastDone || todayIn(timeZone, lastDone.doneAt) !== today) return null;
	return viewer.mayEdit || lastDone.memberId === viewer.memberId ? lastDone : null;
}

/**
 * The toast after a tick. A chore may be done ahead of its day (a weekly one a day early); then
 * the toast names the day it counted for, so a tick on the wrong row is seen and can be undone.
 */
export function doneToast(
	title: string,
	dueDate: string | null,
	today: string,
	t: ChoresT,
	locale: string,
): string {
	const days = dueDate ? daysBetween(today, dueDate) : 0;
	if (!dueDate || days <= 0) return t('done_toast', { title });
	if (days === 1) return t('done_toast_tomorrow', { title });
	return t('done_toast_ahead', { title, day: dueLabel(dueDate, today, t, locale) });
}

export type Group = 'overdue' | 'today' | 'upcoming' | 'done';

/**
 * Whether the chore's turn of today is done: it was ticked today and nothing of it is left to do
 * before tomorrow. Such a chore stays with today's, struck through, until the day is over.
 */
export function doneToday(
	chore: Pick<Chore, 'nextDue' | 'lastDone'>,
	today: string,
	timeZone: string,
): boolean {
	if (!chore.lastDone || todayIn(timeZone, chore.lastDone.doneAt) !== today) return false;
	return !chore.nextDue || compareDates(chore.nextDue, today) > 0;
}

export function groupOf(chore: Pick<Chore, 'nextDue'>, today: string): Group {
	if (!chore.nextDue) return 'done';
	const c = compareDates(chore.nextDue, today);
	return c < 0 ? 'overdue' : c === 0 ? 'today' : 'upcoming';
}
