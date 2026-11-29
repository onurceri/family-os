import { describe, expect, it } from 'vitest';
import { linkableAddress } from './wrong-address.js';

describe('linkableAddress', () => {
	it('links web addresses only', () => {
		expect(linkableAddress('http://localhost:3999')).toBe('http://localhost:3999/');
		expect(linkableAddress('https://family.example.com')).toBe('https://family.example.com/');
		expect(linkableAddress('javascript:alert(1)')).toBeNull();
		expect(linkableAddress('ftp://host')).toBeNull();
		expect(linkableAddress('not an address')).toBeNull();
		expect(linkableAddress(null)).toBeNull();
	});
});
