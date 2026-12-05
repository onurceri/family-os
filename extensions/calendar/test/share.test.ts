import { describe, expect, it } from 'vitest';
import type { Occurrence } from '../src/contract/index.ts';
import {
	canSystemShare,
	icsFileName,
	occurrenceIcs,
	shareMessage,
	shareWords,
	systemShare,
	withExtension,
} from '../src/web/share.ts';
import { wrapText } from '../src/web/share-card.ts';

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

describe('shareWords and shareMessage', () => {
	const options = {
		locale: 'en-US',
		timeZone: 'UTC',
		hourCycle: 'h12' as const,
		allDay: 'All day',
	};

	it('says a timed event with its date block, time and place', () => {
		const words = shareWords(base, options);
		expect(words).toMatchObject({
			weekday: 'Friday',
			day: '12',
			monthYear: 'December 2025',
			date: 'Friday, December 12',
			place: 'City Hall, room 2',
		});
		expect(words.time).toMatch(/^5:30\sPM – 7:00\sPM$/);
		expect(shareMessage(words).split('\n')).toEqual([
			'\u{1F4C5} Recital; bring flowers',
			'Friday, December 12',
			`\u{1F552} ${words.time}`,
			'\u{1F4CD} City Hall, room 2',
		]);
	});

	it('uses the family time zone for the day', () => {
		expect(shareWords(base, { ...options, timeZone: 'Pacific/Kiritimati' }).day).toBe('13');
	});

	it('says a date event as all day, or as a range over several days', () => {
		const oneDay = { ...base, allDay: true, start: null, end: null, location: null };
		const one = shareWords({ ...oneDay, startDate: '2025-12-30', endDate: null }, options);
		expect(one.time).toBe('All day');
		expect(shareMessage(one)).toBe(
			'\u{1F4C5} Recital; bring flowers\nTuesday, December 30\n\u{1F552} All day',
		);
		const several = shareWords(
			{ ...oneDay, startDate: '2025-12-30', endDate: '2026-01-02' },
			options,
		);
		expect(several.time).toBeNull();
		expect(several.date).toBe('Tuesday, December 30 – Friday, January 2');
	});
});

describe('wrapText', () => {
	const measure = (text: string) => text.length * 10;

	it('wraps at words and keeps a word longer than the line whole', () => {
		expect(wrapText('Leo piano recital', 100, measure, 3)).toEqual(['Leo piano', 'recital']);
		expect(wrapText('Supercalifragilistic', 50, measure, 3)).toEqual(['Supercalifragilistic']);
	});

	it('ends the last kept line in an ellipsis that fits', () => {
		const lines = wrapText('one two three four five six', 90, measure, 2);
		expect(lines).toHaveLength(2);
		expect(lines[1]?.endsWith('\u2026')).toBe(true);
		expect(measure(lines[1] as string)).toBeLessThanOrEqual(90);
	});
});

describe('icsFileName', () => {
	it('drops characters file systems refuse', () => {
		expect(icsFileName('Leo: recital / 7pm?')).toBe('Leo recital 7pm.ics');
		expect(icsFileName(' // ')).toBe('event.ics');
		expect(withExtension('Recital.ics', 'png')).toBe('Recital.png');
	});
});

describe('canSystemShare', () => {
	it('is false without Web Share and when the browser refuses the kind of file', () => {
		expect(canSystemShare({ text: 'a' }, {})).toBe(false);
		expect(canSystemShare({ text: 'a' }, { share: async () => {}, canShare: () => false })).toBe(
			false,
		);
		expect(canSystemShare({ text: 'a' }, { share: async () => {} })).toBe(true);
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
