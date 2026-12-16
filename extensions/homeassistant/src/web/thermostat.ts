import {
	type AllowedRange,
	CLIMATE_STEP,
	type Climate,
	MAX_DEGREES,
	MIN_DEGREES,
	type Value,
} from '../contract/index.js';

/**
 * What a thermostat's sheet offers, from what it reads now and the family's range for it: the
 * modes and presets it has, and, in a mode with one target, the target with the lowest and
 * highest it may be set to (its own limits within the family's) and the step of one tap.
 */
export interface Thermostat {
	mode: string;
	modes: string[];
	preset: string | null;
	presets: string[];
	/** Null when there is no one target to set: off, or a mode that keeps a range. */
	target: { value: number; low: number; high: number; step: number } | null;
	/** A heat-and-cool range, shown but set in Home Assistant. */
	range: { low: number; high: number } | null;
	current: number | null;
	action: string | null;
	/** The family's range, to say why a button stops. */
	allowed: AllowedRange | null;
}

/** The widest a thermostat that says no limits can be set: Home Assistant's own defaults. */
const DEFAULT_MIN = 7;
const DEFAULT_MAX = 35;

export function thermostatOf(
	value: Value,
	allowed: AllowedRange | null | undefined,
): Thermostat | null {
	if (value.kind !== 'state' || value.domain !== 'climate') return null;
	const c: Climate | undefined = value.climate;
	const step = c?.step && c.step > 0 ? c.step : CLIMATE_STEP;
	const own = { low: c?.min ?? DEFAULT_MIN, high: c?.max ?? DEFAULT_MAX };
	const low = allowed ? Math.max(own.low, allowed.low) : own.low;
	const high = allowed ? Math.min(own.high, allowed.high) : own.high;
	const target =
		value.state !== 'off' && c?.target != null && low <= high
			? { value: c.target, low, high, step }
			: null;
	return {
		mode: value.state,
		modes: c?.modes ?? [],
		preset: c?.preset ?? null,
		presets: c?.presets ?? [],
		target,
		range:
			value.state !== 'off' && c?.low != null && c?.high != null
				? { low: c.low, high: c.high }
				: null,
		current: value.temperature,
		action: c?.action ?? null,
		allowed: allowed ?? null,
	};
}

/**
 * One tap from `from`, by `direction` steps: onto the thermostat's grid of steps counted from its
 * lowest, and never past its lowest or highest. A target off the grid moves to the next step.
 */
export function stepTarget(
	target: { low: number; high: number; step: number },
	from: number,
	direction: 1 | -1,
): number {
	const { low, high, step } = target;
	const steps = (from - low) / step;
	const on = Math.abs(steps - Math.round(steps)) < 1e-6;
	const next = on
		? Math.round(steps) + direction
		: direction > 0
			? Math.ceil(steps)
			: Math.floor(steps);
	const value = low + next * step;
	// Rounded to the step's own decimals, so 0.5 steps never read 21.499999.
	const rounded = Math.round(value * 1000) / 1000;
	return Math.min(high, Math.max(low, rounded));
}

/** How long after the last tap a target is sent: one request for a run of taps. */
export const SEND_AFTER_MS = 1_200;

/** A typed temperature: digits with a point or a comma, maybe negative; null when it is not one. */
export function parseDegrees(text: string): number | null {
	const trimmed = text.trim().replace(',', '.');
	if (!/^-?\d{1,3}(\.\d{1,2})?$/.test(trimmed)) return null;
	return Number(trimmed);
}

/**
 * The range typed in the settings: null for both empty (the thermostat's own limits), the range
 * when both are temperatures and the first is lower, else `invalid`.
 */
export function parseRange(
	low: string,
	high: string,
): { low: number; high: number } | null | 'invalid' {
	if (low.trim() === '' && high.trim() === '') return null;
	const from = parseDegrees(low);
	const to = parseDegrees(high);
	if (from === null || to === null || from >= to) return 'invalid';
	if (from < MIN_DEGREES || to > MAX_DEGREES) return 'invalid';
	return { low: from, high: to };
}

/** A range as the two fields show it, in the family's region format. */
export const rangeFields = (
	range: AllowedRange | null | undefined,
	format: (n: number) => string,
): [string, string] => (range ? [format(range.low), format(range.high)] : ['', '']);
