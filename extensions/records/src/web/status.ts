import { addDays, compareDates, daysBetween, formatDate } from '@famos/time';
import type { Obligation } from '../contract/index.js';
import type { RecordsT } from './i18n.js';

/** `ended`: a date that only passes (a warranty ends) is behind us; it is never `overdue`. */
export type DueStatus = 'overdue' | 'soon' | 'ok' | 'ended';

type Dated = Pick<Obligation, 'dueDate' | 'leadDays' | 'lapses'>;

/** Overdue (or ended); "soon" once the reminder lead time has begun; otherwise fine. */
export function dueStatus(o: Dated, today: string): DueStatus {
	if (compareDates(o.dueDate, today) < 0) return o.lapses ? 'ended' : 'overdue';
	return compareDates(o.dueDate, addDays(today, o.leadDays)) <= 0 ? 'soon' : 'ok';
}

/** Still ahead or due today, or a duty that is late: what the lists of things to come show. */
export const stillMatters = (o: Dated, today: string) => dueStatus(o, today) !== 'ended';

/** "3 days overdue", "Today", "Tomorrow", "in 12 days · 12 Nov", "Ended on 12 Apr 2025". */
export function dueLabel(
	o: Pick<Obligation, 'dueDate' | 'lapses'>,
	today: string,
	t: RecordsT,
	locale: string,
): string {
	const days = daysBetween(today, o.dueDate);
	const date = formatDate(o.dueDate, locale, { day: 'numeric', month: 'short', year: 'numeric' });
	if (days < 0 && o.lapses) return t('ended_on', { date });
	if (days < -1) return t('overdue_days', { count: -days, date });
	if (days === -1) return t('due_yesterday', { date });
	if (days === 0) return t('due_today');
	if (days === 1) return t('due_tomorrow');
	return t('due_in_days', { count: days, date });
}

/** State text of a row meta: 13/700, one per row. */
export const stateTextClass = (status: DueStatus) =>
	status === 'overdue'
		? 'text-attention font-bold'
		: status === 'soon'
			? 'font-bold text-[color-mix(in_oklab,var(--heat)_50%,var(--ink))]'
			: '';

export const statusClass = (status: DueStatus) =>
	status === 'overdue'
		? 'text-attention font-semibold'
		: status === 'soon'
			? 'text-ink font-semibold'
			: 'text-ink-soft';

/**
 * How far off a date is, in a few words for a row's end: "61 days", "4 months", "2 years". The
 * words and their order come from `locale`.
 */
export function howFar(days: number, locale: string): string {
	const [unit, count] =
		days <= 90
			? (['day', days] as const)
			: days < 730
				? (['month', Math.round(days / 30.44)] as const)
				: (['year', Math.floor(days / 365.25)] as const);
	return new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'long' }).format(count);
}

/** A date for a row or the lit card, with the year only when it is not this one. */
export function shortDate(date: string, today: string, locale: string, weekday = false): string {
	return formatDate(date, locale, {
		day: 'numeric',
		month: 'long',
		...(date.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }),
		...(weekday ? { weekday: 'long' } : {}),
	});
}
