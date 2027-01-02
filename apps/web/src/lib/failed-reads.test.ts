import { describe, expect, it } from 'vitest';
import { noteRead } from './failed-reads.js';

describe('noteRead', () => {
	it('keeps a read that failed until the same one succeeds', () => {
		const failed = new Set<string>();
		noteRead(failed, '/api/v1/a', 500);
		noteRead(failed, '/api/v1/b', new TypeError('Failed to fetch'));
		noteRead(failed, '/api/v1/c', 200);
		expect([...failed]).toEqual(['/api/v1/a', '/api/v1/b']);
		noteRead(failed, '/api/v1/a', 200);
		expect([...failed]).toEqual(['/api/v1/b']);
	});

	it('takes a refusal or a read the page gave up as no failure', () => {
		const failed = new Set<string>();
		noteRead(failed, '/api/v1/a', 403);
		noteRead(failed, '/api/v1/b', 404);
		noteRead(failed, '/api/v1/c', new DOMException('left', 'AbortError'));
		expect(failed.size).toBe(0);
	});
});
