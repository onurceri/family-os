import { addDays } from '@famos/time';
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

/** The message: the title, then when, then where, one per line. */
export function occurrenceMessage(
	occurrence: Pick<Occurrence, 'title' | 'location'>,
	when: string,
): string {
	return [occurrence.title, when, occurrence.location].filter(Boolean).join('\n');
}

/** What the browser can do here; Web Share exists only on secure pages, mostly on phones. */
type Sharer = {
	share?: (data: ShareData) => Promise<void>;
	canShare?: (data: ShareData) => boolean;
};

/** How a share ended: sent to the system's share sheet, cancelled there, or not possible here. */
export type Shared = 'shared' | 'cancelled' | 'unavailable';

/** Opens the system's share sheet with `data` when this browser can share it. */
export async function systemShare(data: ShareData, sharer: Sharer = navigator): Promise<Shared> {
	if (typeof sharer.share !== 'function') return 'unavailable';
	if (sharer.canShare && !sharer.canShare(data)) return 'unavailable';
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
