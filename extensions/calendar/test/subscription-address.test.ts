import { describe, expect, it } from 'vitest';
import { addressError } from '../src/web/subscription-address.ts';

describe('a typed calendar address', () => {
	it('is taken as the server takes it', () => {
		expect(addressError('https://example.org/a.ics', false)).toBeUndefined();
		expect(addressError(' webcal://example.org/a.ics ', false)).toBeUndefined();
		expect(addressError('http://nas.local/a.ics', true)).toBeUndefined();
	});

	it('says what is wrong with one the server would refuse', () => {
		expect(addressError('ftp://example.org/a.ics', false)).toBe('calendar:error_sub_url');
		expect(addressError('example.org/a.ics', false)).toBe('calendar:error_sub_url');
		expect(addressError('https://me:pw@example.org/a.ics', false)).toBe('calendar:error_sub_url');
		expect(addressError('http://example.org/a.ics', false)).toBe('calendar:error_sub_url_local');
	});
});
