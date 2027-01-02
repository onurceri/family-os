import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	clockShift,
	keepLastClock,
	type LastClock,
	parseLastClock,
	readLastClock,
} from './last-clock.js';

const clock: LastClock = {
	locale: 'tr',
	formatLocale: 'tr-TR',
	hourCycle: 'h23',
	timeZone: 'Europe/Istanbul',
	sleep: { from: '22:00', until: '07:00' },
};

afterEach(() => vi.unstubAllGlobals());

describe('the clock a display keeps for when the server is away', () => {
	it('reads back what was kept, and nothing else of the display', () => {
		const kept = new Map<string, string>();
		vi.stubGlobal('localStorage', {
			getItem: (key: string) => kept.get(key) ?? null,
			setItem: (key: string, value: string) => void kept.set(key, value),
		});
		expect(readLastClock()).toBeNull();
		const display = { ...clock, name: 'Hallway', familyName: 'Novak' };
		keepLastClock(display);
		expect(readLastClock()).toEqual(clock);
		expect([...kept.values()].join()).not.toMatch(/Hallway|Novak/);
	});

	it('does without storage', () => {
		vi.stubGlobal('localStorage', undefined);
		expect(() => keepLastClock(clock)).not.toThrow();
		expect(readLastClock()).toBeNull();
	});

	it('refuses what could not be shown', () => {
		const withChange = (change: object) => parseLastClock(JSON.stringify({ ...clock, ...change }));
		expect(parseLastClock(null)).toBeNull();
		expect(parseLastClock('{')).toBeNull();
		expect(parseLastClock('null')).toBeNull();
		expect(withChange({ timeZone: 'Mars/Base' })).toBeNull();
		expect(withChange({ timeZone: undefined })).toBeNull();
		expect(withChange({ formatLocale: 'not a locale' })).toBeNull();
		expect(withChange({ hourCycle: 'h99' })).toBeNull();
		expect(withChange({ sleep: { from: 'late', until: '07:00' } })?.sleep).toBeNull();
	});
});

describe('where the clock stands', () => {
	it('moves every minute, stays near the middle and comes round in an hour', () => {
		const start = Date.UTC(2026, 0, 5, 9, 0);
		const minutes = Array.from({ length: 60 }, (_, i) => clockShift(start + i * 60_000));
		expect(new Set(minutes.map(({ x, y }) => `${x},${y}`)).size).toBe(60);
		for (const { x, y } of minutes) {
			expect(Math.abs(x)).toBeLessThanOrEqual(3);
			expect(Math.abs(y)).toBeLessThanOrEqual(4);
		}
		expect(clockShift(start + 59_999)).toEqual(clockShift(start));
		expect(clockShift(start + 60 * 60_000)).toEqual(clockShift(start));
	});
});
