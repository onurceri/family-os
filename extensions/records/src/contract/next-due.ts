import { daysBetween } from '@famos/time';

/** What a list row says about a record: its soonest duty, in the records extension's words. */
export interface NextDue {
	/** A key of the records catalog, to call with `title` and `count`. */
	key:
		| 'records:line_overdue'
		| 'records:line_today'
		| 'records:line_tomorrow'
		| 'records:line_days';
	title: string;
	count: number;
}

/**
 * The first of the upcoming duties (soonest first, as the records API lists them) that belongs to
 * `recordId`, counted in days from `today`.
 */
export function nextDue(
	upcoming: readonly { recordId: string; title: string; dueDate: string }[],
	recordId: string,
	today: string,
): NextDue | null {
	const duty = upcoming.find((o) => o.recordId === recordId);
	if (!duty) return null;
	const days = daysBetween(today, duty.dueDate);
	const key =
		days < 0
			? 'records:line_overdue'
			: days === 0
				? 'records:line_today'
				: days === 1
					? 'records:line_tomorrow'
					: 'records:line_days';
	return { key, title: duty.title, count: days };
}

/** The soonest upcoming duty of any of `recordIds`, with whose it is; for a page's first line. */
export function soonestDue(
	upcoming: readonly { recordId: string; title: string; dueDate: string }[],
	recordIds: ReadonlySet<string>,
	today: string,
): { recordId: string; due: NextDue } | null {
	const duty = upcoming.find((o) => recordIds.has(o.recordId));
	const due = duty ? nextDue([duty], duty.recordId, today) : null;
	return duty && due ? { recordId: duty.recordId, due } : null;
}
