import { describe, expect, it } from 'vitest';
import { sendErrorKey } from '../src/web/send-error.ts';

describe('sendErrorKey', () => {
	it('names an unreadable photo', () => {
		const error = { status: 400, code: 'bad_request', details: { reason: 'unreadable_photo' } };
		expect(sendErrorKey(error)).toBe('unreadable_photo');
	});

	it('names the daily limit and falls back for the rest', () => {
		expect(sendErrorKey({ status: 429, code: 'limit_reached' })).toBe('quota');
		expect(sendErrorKey({ status: 400, code: 'bad_request' })).toBe('error');
		expect(sendErrorKey(new Error('offline'))).toBe('error');
	});
});
