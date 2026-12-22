import { addDays, compareDates, fromRRule, nextDate, nextEveryDue } from '@famos/time';

/**
 * The dates of a repeating task. A plain monthly repeat is counted from the series' first date and
 * a day a short month lacks falls on its last day (31 January, 28 February, 31 March), as chores
 * and record duties do; RFC 5545 would skip February. A rule that names its own days keeps the
 * RFC meaning.
 */
export function nextTaskDate(start: string, rrule: string, after: string): string | null {
	const rule = fromRRule(rrule, 'UTC');
	if (rule?.freq !== 'monthly') return nextDate({ date: start, rrule }, after);
	const next =
		compareDates(after, start) < 0 ? start : nextEveryDue(start, { months: rule.interval }, after);
	return rule.until && compareDates(next, rule.until) > 0 ? null : next;
}

/** The dates of the series within [from, to]. */
export function taskDates(start: string, rrule: string, from: string, to: string): string[] {
	const dates: string[] = [];
	let day = nextTaskDate(start, rrule, addDays(from, -1));
	while (day !== null && compareDates(day, to) <= 0) {
		dates.push(day);
		day = nextTaskDate(start, rrule, day);
	}
	return dates;
}
