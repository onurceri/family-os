import { describe, expect, it } from 'vitest';
import { givenOnError } from '../src/web/given-on.ts';

describe('givenOnError', () => {
	it('refuses a day after today', () => {
		expect(givenOnError('2027-03-01', '2027-01-02')).toBe('pets:treatment_future');
	});

	it('takes today and earlier', () => {
		expect(givenOnError('2027-01-02', '2027-01-02')).toBeUndefined();
		expect(givenOnError('2026-12-31', '2027-01-02')).toBeUndefined();
	});

	it('asks for a day', () => {
		expect(givenOnError('', '2027-01-02')).toBeDefined();
	});
});
