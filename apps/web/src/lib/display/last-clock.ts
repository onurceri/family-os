import { isLocale } from '@famos/i18n';
import type { HourCycle } from '@famos/time';
import type { SleepWindow } from '#lib/sleep.js';

/**
 * What a family display needs to show the time without the server: the family's language, region
 * formats, clock, time zone and the screen's dark hours, as it last heard them. Kept on the
 * screen, so one that restarts while FamilyOS cannot be reached still shows the right clock.
 */
export interface LastClock {
	locale: string;
	formatLocale: string;
	hourCycle: HourCycle;
	timeZone: string;
	sleep: SleepWindow | null;
}

const STORAGE_KEY = 'famos.display-clock';
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** The stored text as settings `Intl` accepts; null when there is none or it cannot be used. */
export function parseLastClock(raw: string | null): LastClock | null {
	if (!raw) return null;
	try {
		const { locale, formatLocale, hourCycle, timeZone, sleep } = JSON.parse(raw) as LastClock;
		if (!isLocale(locale) || (hourCycle !== 'h12' && hourCycle !== 'h23')) return null;
		if (typeof formatLocale !== 'string' || typeof timeZone !== 'string') return null;
		// Each throws on what this browser does not know.
		Intl.getCanonicalLocales(formatLocale);
		new Intl.DateTimeFormat(undefined, { timeZone });
		const dark = sleep && TIME.test(sleep.from) && TIME.test(sleep.until);
		return {
			locale,
			formatLocale,
			hourCycle,
			timeZone,
			sleep: dark ? { from: sleep.from, until: sleep.until } : null,
		};
	} catch {
		return null;
	}
}

export function readLastClock(): LastClock | null {
	try {
		return parseLastClock(localStorage.getItem(STORAGE_KEY));
	} catch {
		return null;
	}
}

export function keepLastClock(clock: LastClock): void {
	const { locale, formatLocale, hourCycle, timeZone, sleep } = clock;
	try {
		localStorage.setItem(
			STORAGE_KEY,
			JSON.stringify({ locale, formatLocale, hourCycle, timeZone, sleep }),
		);
	} catch {
		// Storage full or unavailable: the screen falls back to the browser's own formats.
	}
}

/** How far the clock moves from the middle, in percent of the screen's width and height. */
const REACH = { x: 3, y: 4 };

/**
 * Where the clock stands at a moment: a little further round an ellipse every minute, once round
 * in an hour, so it never marks the screen.
 */
export function clockShift(at: number): { x: number; y: number } {
	const turn = ((Math.floor(at / 60_000) % 60) / 60) * 2 * Math.PI;
	const round = (value: number) => Math.round(value * 100) / 100 + 0;
	return { x: round(Math.cos(turn) * REACH.x), y: round(Math.sin(turn) * REACH.y) };
}
