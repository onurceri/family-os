import { describe, expect, it } from 'vitest';
import type { Occurrence } from '../src/contract/index.ts';
import { icsFileName, occurrenceIcs, occurrenceMessage, systemShare } from '../src/web/share.ts';

const base: Occurrence = {
	eventId: 'cal_event_1',
	key: '1765560600000',
	title: 'Recital; bring flowers',
	allDay: false,
	start: Date.UTC(2025, 11, 12, 17, 30),
	end: Date.UTC(2025, 11, 12, 19, 0),
	startDate: null,
	endDate: null,
	memberIds: ['mem_1'],
	location: 'City Hall, room 2',
	recurring: false,
	notes: null,
	source: null,
	editable: true,
	tags: [],
};
const now = Date.UTC(2025, 11, 1, 8, 0);

describe('occurrenceIcs', () => {
	it('writes one timed event in UTC with its title and place escaped', () => {
		const ics = occurrenceIcs(base, now);
		expect(ics.split('\r\n')).toEqual([
			'BEGIN:VCALENDAR',
			'VERSION:2.0',
			'PRODID:-//FamilyOS//Calendar//EN',
			'CALSCALE:GREGORIAN',
			'METHOD:PUBLISH',
			'BEGIN:VEVENT',
			'UID:cal_event_1@familyos',
			'DTSTAMP:20251201T080000Z',
			'DTSTART:20251212T173000Z',
			'DTEND:20251212T190000Z',
			'SUMMARY:Recital\\; bring flowers',
			'LOCATION:City Hall\\, room 2',
			'END:VEVENT',
			'END:VCALENDAR',
			'',
		]);
	});

	it('writes an all-day date with an exclusive end and leaves notes and people out', () => {
		const ics = occurrenceIcs(
			{
				...base,
				allDay: true,
				start: null,
				end: null,
				startDate: '2025-12-30',
				endDate: '2025-12-31',
				location: null,
				notes: 'private',
			},
			now,
		);
		expect(ics).toContain('DTSTART;VALUE=DATE:20251230\r\n');
		expect(ics).toContain('DTEND;VALUE=DATE:20260101\r\n');
		expect(ics).not.toContain('LOCATION');
		expect(ics).not.toContain('private');
		expect(ics).not.toContain('mem_1');
	});

	it('gives one date of a repeating event a UID of its own', () => {
		expect(occurrenceIcs({ ...base, recurring: true }, now)).toContain(
			'UID:cal_event_1-1765560600000@familyos\r\n',
		);
	});

	it('folds long lines', () => {
		const ics = occurrenceIcs({ ...base, title: 'x'.repeat(200) }, now);
		for (const line of ics.split('\r\n')) expect(line.length).toBeLessThanOrEqual(75);
	});
});

describe('occurrenceMessage', () => {
	it('puts the title, when and where on their own lines', () => {
		expect(occurrenceMessage(base, 'Fri 12 Dec, 17:30–19:00')).toBe(
			'Recital; bring flowers\nFri 12 Dec, 17:30–19:00\nCity Hall, room 2',
		);
		expect(occurrenceMessage({ title: 'Swim', location: null }, 'Today')).toBe('Swim\nToday');
	});
});

describe('icsFileName', () => {
	it('drops characters file systems refuse', () => {
		expect(icsFileName('Leo: recital / 7pm?')).toBe('Leo recital 7pm.ics');
		expect(icsFileName(' // ')).toBe('event.ics');
	});
});

describe('systemShare', () => {
	it('says when the browser cannot share, so the caller falls back', async () => {
		expect(await systemShare({ text: 'a' }, {})).toBe('unavailable');
		expect(await systemShare({ text: 'a' }, { share: async () => {}, canShare: () => false })).toBe(
			'unavailable',
		);
	});

	it('shares, and tells a closed sheet from a failure', async () => {
		expect(await systemShare({ text: 'a' }, { share: async () => {} })).toBe('shared');
		const abort = async () => {
			throw new DOMException('closed', 'AbortError');
		};
		expect(await systemShare({ text: 'a' }, { share: abort })).toBe('cancelled');
		const fail = async () => {
			throw new DOMException('no', 'NotAllowedError');
		};
		expect(await systemShare({ text: 'a' }, { share: fail })).toBe('unavailable');
	});
});
