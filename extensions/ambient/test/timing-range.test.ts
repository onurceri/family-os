import { describe, expect, it } from 'vitest';
import { timingFits } from '../src/web/timing-range.js';

describe('timingFits', () => {
	it('takes whole numbers inside the limits only', () => {
		expect(timingFits('idleMinutes', 5)).toBe(true);
		for (const value of [-3, 0, 2.5, 241, null])
			expect(timingFits('idleMinutes', value)).toBe(false);
		expect(timingFits('slideSeconds', 4)).toBe(false);
		expect(timingFits('slideSeconds', 600)).toBe(true);
	});
});
