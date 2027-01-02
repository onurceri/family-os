import { describe, expect, it } from 'vitest';
import { parseLimit } from './ai-limit.js';

describe('parseLimit', () => {
	it('reads amounts and counts; empty means no limit', () => {
		expect(parseLimit(' ', 'cost')).toBeNull();
		expect(parseLimit('0,75', 'cost')).toBe(0.75);
		expect(parseLimit('20', 'calls')).toBe(20);
	});
	it('never takes a typo for no limit', () => {
		for (const text of ['abc', '-5', '0', '1e9', '5 $', '1.000,50'])
			expect(parseLimit(text, 'cost'), text).toBe('invalid');
		for (const text of ['abc', '-5', '0', '2.5', '1.000', '2000000'])
			expect(parseLimit(text, 'calls'), text).toBe('invalid');
	});
});
