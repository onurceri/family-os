import { describe, expect, it } from 'vitest';
import { skyPhase, weatherArt } from '../src/famos/weather-art.ts';

const at = (time: string) => Date.parse(`2026-03-10T${time}:00Z`);
const phase = (time: string, rise?: string, set?: string) =>
	skyPhase(at(time), 'UTC', rise ? at(rise) : null, set ? at(set) : null);

describe('the weather window', () => {
	it('puts dawn and dusk around the sun and falls back to 7 and 19', () => {
		expect(phase('06:20', '06:30', '18:00')).toBe('dawn');
		expect(phase('07:59', '06:30', '18:00')).toBe('dawn');
		expect(phase('08:00', '06:30', '18:00')).toBe('day');
		expect(phase('16:45', '06:30', '18:00')).toBe('dusk');
		expect(phase('18:45', '06:30', '18:00')).toBe('night');
		expect(phase('05:00', '06:30', '18:00')).toBe('night');
		expect(phase('12:00')).toBe('day');
		expect(phase('18:00')).toBe('dusk');
		expect(phase('23:00')).toBe('night');
	});

	it('draws with theme tokens only, and under 120 shapes', () => {
		for (const code of [0, 2, 3, 45, 51, 61, 71, 95]) {
			for (const p of ['dawn', 'day', 'dusk', 'night'] as const) {
				const art = weatherArt(code, p);
				expect(art).not.toMatch(/#[0-9a-f]{3}|rgb\(|color-mix/i);
				expect(art.match(/<(path|circle|rect|g)\b/g)?.length ?? 0).toBeLessThan(120);
			}
		}
	});
});
