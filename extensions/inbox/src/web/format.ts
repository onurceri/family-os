import { daysBetween, todayIn } from '@famos/time';
import type { AppContext } from '@famos/ui/app';

/**
 * When a capture was made, in the family's region formats (never the UI language): "Thu 18:52",
 * or "Thu 6:52 PM" on a 12-hour clock, whose hour has no leading zero. A week or more later the
 * weekday alone would name another day, so the date takes its place ("29 Oct 18:52").
 */
export function captureTime(app: AppContext, at: number, now = Date.now()): string {
	const timeZone = app.timeZone();
	const day = todayIn(timeZone, at);
	const today = todayIn(timeZone, now);
	const date: Intl.DateTimeFormatOptions =
		daysBetween(day, today) > 6
			? {
					day: 'numeric',
					month: 'short',
					...(day.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }),
				}
			: { weekday: 'short' };
	return new Intl.DateTimeFormat(app.dateLocale(), {
		...date,
		hour: app.hourCycle() === 'h12' ? 'numeric' : '2-digit',
		minute: '2-digit',
		hourCycle: app.hourCycle(),
		timeZone,
	}).format(at);
}
