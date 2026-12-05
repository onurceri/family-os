import { addDays, formatDate, formatTime, type HourCycle } from '@famos/time';
import { escapeText, foldLine } from '../contract/ics-text.js';
import type { Occurrence } from '../contract/index.js';

/**
 * Sharing one event with someone who does not use FamilyOS: a calendar file (.ics) any calendar
 * app can add, or a short message for a chat. Only the tapped date is shared, never the series it
 * belongs to, and neither carries the notes or who in the family it is for: those stay at home.
 */

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

const utcStamp = (ms: number) => {
	const d = new Date(ms);
	return `${pad(d.getUTCFullYear(), 4)}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
};

const dateStamp = (date: string) => date.replaceAll('-', '');

/** The occurrence as a VCALENDAR with one VEVENT; `now` is its DTSTAMP. */
export function occurrenceIcs(occurrence: Occurrence, now: number): string {
	// One date of a repeating event gets a UID of its own, so adding two dates keeps both.
	const uid = occurrence.recurring
		? `${occurrence.eventId}-${occurrence.key}@familyos`
		: `${occurrence.eventId}@familyos`;
	const lines = [
		'BEGIN:VCALENDAR',
		'VERSION:2.0',
		'PRODID:-//FamilyOS//Calendar//EN',
		'CALSCALE:GREGORIAN',
		'METHOD:PUBLISH',
		'BEGIN:VEVENT',
		`UID:${uid}`,
		`DTSTAMP:${utcStamp(now)}`,
	];
	if (occurrence.allDay) {
		const start = occurrence.startDate as string;
		lines.push(`DTSTART;VALUE=DATE:${dateStamp(start)}`);
		// DTEND of a date event is exclusive.
		lines.push(`DTEND;VALUE=DATE:${dateStamp(addDays(occurrence.endDate ?? start, 1))}`);
	} else {
		lines.push(
			`DTSTART:${utcStamp(occurrence.start as number)}`,
			`DTEND:${utcStamp(occurrence.end as number)}`,
		);
	}
	lines.push(`SUMMARY:${escapeText(occurrence.title)}`);
	if (occurrence.location) lines.push(`LOCATION:${escapeText(occurrence.location)}`);
	lines.push('END:VEVENT', 'END:VCALENDAR');
	return `${lines.map(foldLine).join('\r\n')}\r\n`;
}

/** A file name from the title: characters file systems refuse are dropped. */
export function icsFileName(title: string): string {
	const base = title
		.replace(/[\\/:*?"<>|\p{Cc}]+/gu, ' ')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, 60)
		.trim();
	return `${base || 'event'}.ics`;
}

/** How the event is said to someone else: each line of the card and the message. */
export interface ShareWords {
	title: string;
	/** "Saturday", "12", "December 2026": the card's date block. */
	weekday: string;
	day: string;
	monthYear: string;
	/** "Saturday, December 12", or a range for a date event over several days. */
	date: string;
	/** "5:30 PM – 7:00 PM", or the all-day label for a one-day date event; null when `date` says it. */
	time: string | null;
	place: string | null;
}

/** The words of an occurrence in the reader's date locale and the family's time zone. */
export function shareWords(
	occurrence: Occurrence,
	options: { locale: string; timeZone: string; hourCycle?: HourCycle; allDay: string },
): ShareWords {
	const { locale, timeZone } = options;
	const startDate = occurrence.allDay
		? (occurrence.startDate as string)
		: new Intl.DateTimeFormat('en-CA', { timeZone }).format(occurrence.start as number);
	const part = (o: Intl.DateTimeFormatOptions) => formatDate(startDate, locale, o);
	const endDate = occurrence.allDay ? occurrence.endDate : null;
	const several = Boolean(endDate && endDate !== startDate);
	const clock = (ms: number) => formatTime(ms, timeZone, locale, options.hourCycle);
	return {
		title: occurrence.title,
		weekday: part({ weekday: 'long' }),
		day: part({ day: 'numeric' }),
		monthYear: part({ month: 'long', year: 'numeric' }),
		date: several
			? `${formatDate(startDate, locale)} – ${formatDate(endDate as string, locale)}`
			: formatDate(startDate, locale),
		time: occurrence.allDay
			? several
				? null
				: options.allDay
			: `${clock(occurrence.start as number)} – ${clock(occurrence.end as number)}`,
		place: occurrence.location,
	};
}

/** The message: one line each for the title, the date, the time and the place. */
export function shareMessage(words: ShareWords): string {
	return [
		`\u{1F4C5} ${words.title}`,
		words.date,
		words.time && `\u{1F552} ${words.time}`,
		words.place && `\u{1F4CD} ${words.place}`,
	]
		.filter(Boolean)
		.join('\n');
}

/** What the browser can do here; Web Share exists only on secure pages, mostly on phones. */
type Sharer = {
	share?: (data: ShareData) => Promise<void>;
	canShare?: (data: ShareData) => boolean;
};

/** How a share ended: sent to the system's share sheet, cancelled there, or not possible here. */
export type Shared = 'shared' | 'cancelled' | 'unavailable';

/** Whether this browser can hand `data` to the system's share sheet (Android cannot pass .ics). */
export function canSystemShare(data: ShareData, sharer: Sharer = navigator): boolean {
	if (typeof sharer.share !== 'function') return false;
	try {
		return !sharer.canShare || sharer.canShare(data);
	} catch {
		return false;
	}
}

/** Opens the system's share sheet with `data` when this browser can share it. */
export async function systemShare(data: ShareData, sharer: Sharer = navigator): Promise<Shared> {
	if (!canSystemShare(data, sharer) || !sharer.share) return 'unavailable';
	try {
		await sharer.share(data);
		return 'shared';
	} catch (error) {
		// The person closed the sheet: nothing more to do.
		if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
		return 'unavailable';
	}
}

/** Saves the calendar file through a temporary link, for browsers that cannot share files. */
export function downloadFile(file: File): void {
	const url = URL.createObjectURL(file);
	const link = document.createElement('a');
	link.href = url;
	link.download = file.name;
	link.style.display = 'none';
	document.body.appendChild(link);
	link.click();
	link.remove();
	// Some browsers read the address after click returns.
	setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** The ways an event can be sent. */
export const SHARE_KINDS = ['picture', 'text', 'file'] as const;
export type ShareKind = (typeof SHARE_KINDS)[number];

const KIND_KEY = 'famos.calendar.shareKind';

/** The way this device last shared an event; a picture the first time. */
export function loadShareKind(): ShareKind {
	try {
		const kind = localStorage.getItem(KIND_KEY);
		return SHARE_KINDS.find((k) => k === kind) ?? 'picture';
	} catch {
		return 'picture';
	}
}

export function saveShareKind(kind: ShareKind): void {
	try {
		localStorage.setItem(KIND_KEY, kind);
	} catch {
		// Not remembered; sharing still works.
	}
}

/** A file name with another extension (the picture of `Recital.ics` is `Recital.png`). */
export const withExtension = (name: string, extension: string) =>
	name.replace(/\.ics$/, `.${extension}`);
