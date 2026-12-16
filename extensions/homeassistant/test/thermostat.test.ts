import { describe, expect, it } from 'vitest';
import type { Value } from '../src/contract/index.ts';
import { parseDegrees, parseRange, stepTarget, thermostatOf } from '../src/web/thermostat.ts';

const climate = (state: string, extra: Record<string, unknown> = {}): Value => ({
	kind: 'state',
	domain: 'climate',
	state,
	temperature: 20.5,
	climate: {
		target: 21,
		low: null,
		high: null,
		action: 'heating',
		preset: 'none',
		unit: '°C',
		min: 7,
		max: 30,
		step: 0.5,
		modes: ['off', 'heat'],
		presets: ['none', 'eco'],
		...extra,
	},
});

describe('a thermostat sheet', () => {
	it('offers its target within its own limits, narrowed by the family range', () => {
		expect(thermostatOf(climate('heat'), null)?.target).toEqual({
			value: 21,
			low: 7,
			high: 30,
			step: 0.5,
		});
		expect(thermostatOf(climate('heat'), { low: 18, high: 24 })?.target).toEqual({
			value: 21,
			low: 18,
			high: 24,
			step: 0.5,
		});
		expect(thermostatOf(climate('heat'), { low: 0, high: 50 })?.target).toMatchObject({
			low: 7,
			high: 30,
		});
	});

	it('has no target when off or keeping a range, and a step of half a degree when it says none', () => {
		expect(thermostatOf(climate('off'), null)?.target).toBeNull();
		const ranged = thermostatOf(climate('heat_cool', { target: null, low: 19, high: 24 }), null);
		expect(ranged?.target).toBeNull();
		expect(ranged?.range).toEqual({ low: 19, high: 24 });
		expect(thermostatOf(climate('heat', { step: null }), null)?.target?.step).toBe(0.5);
		expect(thermostatOf({ kind: 'unavailable' }, null)).toBeNull();
	});
});

describe('one tap', () => {
	const target = { low: 18, high: 24, step: 0.5 };
	it('moves one step, and stops at the ends', () => {
		expect(stepTarget(target, 21, 1)).toBe(21.5);
		expect(stepTarget(target, 21, -1)).toBe(20.5);
		expect(stepTarget(target, 24, 1)).toBe(24);
		expect(stepTarget(target, 18, -1)).toBe(18);
	});
	it('moves a target off the grid onto the next step, and one beyond the range into it', () => {
		expect(stepTarget(target, 21.2, 1)).toBe(21.5);
		expect(stepTarget(target, 21.2, -1)).toBe(21);
		expect(stepTarget(target, 26, -1)).toBe(24);
		expect(stepTarget({ low: 7, high: 30, step: 0.1 }, 21.3, 1)).toBe(21.4);
	});
});

describe('the allowed temperatures typed in', () => {
	it('reads a point or a comma', () => {
		expect(parseDegrees('21.5')).toBe(21.5);
		expect(parseDegrees(' 21,5 ')).toBe(21.5);
		expect(parseDegrees('-5')).toBe(-5);
		for (const bad of ['', 'abc', '1e3', '21.5.1', '2,1,5']) expect(parseDegrees(bad)).toBeNull();
	});
	it('is none when both are empty, and invalid unless the first is lower', () => {
		expect(parseRange('', ' ')).toBeNull();
		expect(parseRange('18', '24')).toEqual({ low: 18, high: 24 });
		expect(parseRange('24', '18')).toBe('invalid');
		expect(parseRange('18', '')).toBe('invalid');
		expect(parseRange('18', '18')).toBe('invalid');
		expect(parseRange('-60', '24')).toBe('invalid');
	});
});
