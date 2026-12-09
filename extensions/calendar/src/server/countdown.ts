import { addDays, daysBetween, todayIn, zoned } from '@famos/time';
import type { CountdownItem } from '../contract/index.ts';
import { type EventRow, expandRow } from './store.ts';

/** How far ahead the next date of a repeating event is looked for: a yearly one is always found. */
const LOOK_AHEAD_DAYS = 400;

type CountdownRow = Pick<
	EventRow,
	| 'id'
	| 'title'
	| 'all_day'
	| 'start_date'
	| 'end_date'
	| 'starts_at'
	| 'ends_at'
	| 'time_zone'
	| 'rrule'
	| 'exdates'
	| 'series_end'
>;

/**
 * The first date of a marked event that has not started: the event itself, or the next date of a
 * repeating one (skipped dates left out). A timed event is gone once it has started; an all-day
 * one stays through its first day.
 */
function nextStart(row: CountdownRow, now: number, timeZone: string): CountdownItem | null {
	// A series that ended before now has nothing left to look for.
	if (row.series_end !== null && row.series_end < now) return null;
	const today = todayIn(timeZone, now);
	const found = expandRow(row, today, addDays(today, LOOK_AHEAD_DAYS), timeZone);
	for (const o of found) {
		if (o.allDay) {
			if (o.startDate < today) continue;
			return {
				id: row.id,
				title: row.title,
				allDay: true,
				date: o.startDate,
				startsAt: null,
				daysLeft: daysBetween(today, o.startDate),
				occurrenceKey: o.key,
			};
		}
		if (o.start <= now) continue;
		const date = zoned(o.start, timeZone).toPlainDate().toString();
		return {
			id: row.id,
			title: row.title,
			allDay: false,
			date,
			startsAt: o.start,
			daysLeft: daysBetween(today, date),
			occurrenceKey: o.key,
		};
	}
	return null;
}

/**
 * The marked events that have not started, nearest first (ties by title): the first `limit` of
 * them and how many there are in all. Days are counted in the family time zone.
 */
export function upcomingCountdowns(
	rows: readonly CountdownRow[],
	now: number,
	timeZone: string,
	limit: number,
): { items: CountdownItem[]; total: number } {
	const all = rows
		.map((row) => nextStart(row, now, timeZone))
		.filter((item): item is CountdownItem => item !== null)
		.sort(
			(a, b) =>
				a.date.localeCompare(b.date) ||
				(a.startsAt ?? 0) - (b.startsAt ?? 0) ||
				a.title.localeCompare(b.title),
		);
	return { items: all.slice(0, limit), total: all.length };
}
