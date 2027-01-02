import { describe, expect, it } from 'vitest';
import { isHttpsAddress, packReason } from './pack-problem.js';

describe('a refused pack', () => {
	it('is told apart by what the server says', () => {
		expect(packReason('Invalid manifest (id: Use lowercase letters)')).toBe('manifest');
		expect(packReason('The pack is made for FamilyOS >=9, this is 1.0.0')).toBe('version');
		expect(packReason('Contrast: ink on wall (day) is 1.2:1, needs 4.5:1')).toBe('contrast');
		expect(packReason('The pack is larger than 2 MB')).toBe('too_large');
		expect(packReason('Font file "a.woff2" is not a WOFF2 font')).toBe('fonts');
		expect(packReason('Missing token "radius"')).toBe('tokens');
		expect(packReason('Token "ink" in day must be opaque')).toBe('tokens');
		expect(packReason('The pack has no usable strings')).toBe('no_strings');
		expect(packReason('Something new')).toBe('other');
	});

	it('only comes from an https address', () => {
		expect(isHttpsAddress(' HTTPS://example.com/a.json')).toBe(true);
		expect(isHttpsAddress('http://example.com/a.json')).toBe(false);
	});
});
