import { describe, expect, it, vi } from 'vitest';
import { keepFirstReads } from './first-reads.js';

describe('first reads', () => {
	it('a page a worker already controls names nothing', () => {
		const watch = vi.fn();
		keepFirstReads({ postMessage: vi.fn() }, () => true, watch);
		expect(watch).not.toHaveBeenCalled();
	});

	it('names the API reads of an uncontrolled page, now and later, and watches once', () => {
		const postMessage = vi.fn();
		let read: (urls: string[]) => void = () => {};
		const watch = vi.fn((onUrls: (urls: string[]) => void) => {
			read = onUrls;
		});
		let controlled = false;
		keepFirstReads({ postMessage }, () => controlled, watch);
		keepFirstReads({ postMessage }, () => controlled, watch);
		expect(watch).toHaveBeenCalledTimes(1);
		read(['http://home/app.js', 'http://home/api/v1/core/me']);
		read(['http://home/api/v1/calendar/events?from=1']);
		read(['http://home/style.css']);
		expect(postMessage.mock.calls.map(([m]) => m.urls)).toEqual([
			['http://home/api/v1/core/me'],
			['http://home/api/v1/calendar/events?from=1'],
		]);
		controlled = true;
		read(['http://home/api/v1/core/members']);
		expect(postMessage).toHaveBeenCalledTimes(2);
	});
});
