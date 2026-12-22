import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRetry, isPassing } from './session-retry.js';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('session retry', () => {
	it('takes a server failure for passing and a refusal for an answer', () => {
		expect([500, 502, 503, 408, 429].every(isPassing)).toBe(true);
		expect([401, 403, 404].some(isPassing)).toBe(false);
	});

	it('asks again with a growing wait, and starts over after a success', () => {
		const run = vi.fn();
		const retry = createRetry(run, new EventTarget(), new EventTarget());
		retry.later();
		vi.advanceTimersByTime(2000);
		expect(run).toHaveBeenCalledTimes(1);
		retry.later();
		vi.advanceTimersByTime(2000);
		expect(run).toHaveBeenCalledTimes(1);
		vi.advanceTimersByTime(2000);
		expect(run).toHaveBeenCalledTimes(2);
		retry.done();
		retry.later();
		vi.advanceTimersByTime(2000);
		expect(run).toHaveBeenCalledTimes(3);
	});

	it('asks at once when back online or in front, only while something failed', () => {
		const run = vi.fn();
		const win = new EventTarget();
		const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' });
		const retry = createRetry(run, win, doc);
		win.dispatchEvent(new Event('online'));
		expect(run).not.toHaveBeenCalled();
		retry.later();
		win.dispatchEvent(new Event('online'));
		expect(run).toHaveBeenCalledTimes(1);
		retry.later();
		doc.dispatchEvent(new Event('visibilitychange'));
		expect(run).toHaveBeenCalledTimes(2);
		retry.later();
		retry.done();
		vi.advanceTimersByTime(60_000);
		win.dispatchEvent(new Event('online'));
		expect(run).toHaveBeenCalledTimes(2);
	});
});
