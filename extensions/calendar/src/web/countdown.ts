import { daysBetween, formatDate, formatTime, type HourCycle, todayIn } from '@famos/time';
import type { CountdownItem } from '../contract/index.js';

/** Most rows Today's card and a display's widget show. */
export const SHOWN = 3;

/** A marked event as a row, its days counted from `now` in the family time zone. */
export interface CountdownRow extends CountdownItem {
	daysLeft: number;
}

/**
 * The rows still counting at `now`: days are counted again here (so they change at the family's
 * midnight without a reload) and a timed event that has started is gone. `total` says how many
 * marked events there were, so the rest is "and N more".
 */
export function rowsAt(
	items: readonly CountdownItem[],
	total: number,
	now: number,
	timeZone: string,
): { rows: CountdownRow[]; more: number } {
	const today = todayIn(timeZone, now);
	const rows = items
		.map((item) => ({ ...item, daysLeft: daysBetween(today, item.date) }))
		.filter((row) => row.daysLeft >= 0 && (row.startsAt === null || row.startsAt > now));
	const gone = items.length - rows.length;
	const shown = rows.slice(0, SHOWN);
	return { rows: shown, more: Math.max(0, total - gone - shown.length) };
}

export interface CountdownWords {
	/** "Today", the word that stands where the number would be. */
	today: string;
	tomorrow: string;
	/** "day" / "days". */
	unit(days: number): string;
	/** "Today · 6:30 PM". */
	todayAt(time: string): string;
}

export interface CountdownFormat {
	timeZone: string;
	dateLocale: string;
	hourCycle?: HourCycle;
}

/** What stands where the number would be: the days, or "Today" on the day itself. */
export const numberOf = (row: CountdownRow, words: CountdownWords): string | undefined =>
	row.daysLeft === 0 ? words.today : undefined;

/**
 * The line under a title: "days · Friday, December 25". Tomorrow says so on Today (`compact`
 * off); on a display a date more than a week away drops its weekday, so it stays short.
 */
export function lineOf(
	row: CountdownRow,
	words: CountdownWords,
	f: CountdownFormat,
	compact: boolean,
): string {
	if (row.daysLeft === 0 && row.startsAt !== null)
		return words.todayAt(formatTime(row.startsAt, f.timeZone, f.dateLocale, f.hourCycle));
	// Far enough ahead that the same date could be mistaken for the one coming up: say the year.
	const year = row.daysLeft > 330 ? { year: 'numeric' as const } : {};
	const date = formatDate(row.date, f.dateLocale, {
		...(compact && row.daysLeft >= 7 ? {} : { weekday: 'long' as const }),
		month: 'long',
		day: 'numeric',
		...year,
	});
	if (row.daysLeft === 0) return date;
	const named = !compact && row.daysLeft === 1 ? `${words.tomorrow}, ${date}` : date;
	return `${words.unit(row.daysLeft)} · ${named}`;
}
