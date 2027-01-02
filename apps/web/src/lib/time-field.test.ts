import { describe, expect, it } from 'vitest';
import { timeError, timeOr } from './time-field.js';

describe('time field', () => {
	it('says a time is needed while it is empty', () => {
		expect(timeError('')).toBe('app:field_time_required');
		expect(timeError('08:30')).toBeUndefined();
	});

	// An empty reminder time made the server refuse every other region setting.
	it('sends the saved time while it is empty', () => {
		expect(timeOr('', '08:30')).toBe('08:30');
		expect(timeOr('07:00', '08:30')).toBe('07:00');
	});
});
