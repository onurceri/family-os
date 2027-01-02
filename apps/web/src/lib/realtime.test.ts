import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@famos/ui/famos', () => ({ forgetSharedReads: () => {} }));

class FakeSocket {
	static all: FakeSocket[] = [];
	onopen: (() => void) | null = null;
	onclose: ((e?: { code?: number }) => void) | null = null;
	onmessage: ((m: { data: string }) => void) | null = null;
	closed = false;
	constructor(readonly url: string) {
		FakeSocket.all.push(this);
	}
	/** The connection drops by itself. */
	drop(code?: number) {
		this.closed = true;
		this.onclose?.(code === undefined ? undefined : { code });
	}
	say(data: unknown) {
		this.onmessage?.({ data: JSON.stringify(data) });
	}
	close() {
		this.closed = true;
		this.onclose?.();
	}
}
const live = () => FakeSocket.all.filter((s) => !s.closed);

let realtime: typeof import('./realtime.js');
let visibility: 'visible' | 'hidden';
let doc: EventTarget;
let win: EventTarget;
const last = () => FakeSocket.all.at(-1) as FakeSocket;

beforeEach(async () => {
	vi.useFakeTimers();
	FakeSocket.all = [];
	vi.stubGlobal('WebSocket', FakeSocket);
	vi.stubGlobal('location', { protocol: 'http:', host: 'x.test' });
	visibility = 'visible';
	doc = Object.defineProperty(new EventTarget(), 'visibilityState', { get: () => visibility });
	win = new EventTarget();
	vi.stubGlobal('document', doc);
	vi.stubGlobal('window', win);
	vi.resetModules();
	realtime = await import('./realtime.js');
});

afterEach(() => {
	realtime.disconnectRealtime();
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

describe('realtime', () => {
	it('reads again once the first connection opens after an attempt that failed', () => {
		const reread = vi.fn();
		realtime.onReconnect(reread);
		realtime.connectRealtime();
		last().drop();
		vi.advanceTimersByTime(1000);
		last().onopen?.();
		expect(reread).toHaveBeenCalledTimes(1);
	});

	it('does not reopen after a disconnect during the wait before a reconnect', () => {
		realtime.connectRealtime();
		FakeSocket.all[0]?.drop();
		realtime.disconnectRealtime();
		vi.advanceTimersByTime(60_000);
		expect(FakeSocket.all).toHaveLength(1);
	});

	it('has one socket after a disconnect and a connect inside the wait', () => {
		realtime.connectRealtime();
		FakeSocket.all[0]?.drop();
		realtime.disconnectRealtime();
		realtime.connectRealtime();
		vi.advanceTimersByTime(60_000);
		expect(live()).toHaveLength(1);
	});

	it('connecting twice opens one socket', () => {
		realtime.connectRealtime();
		realtime.disconnectRealtime();
		realtime.connectRealtime();
		realtime.connectRealtime();
		expect(live()).toHaveLength(1);
	});

	it('reconnects after the socket drops', () => {
		realtime.connectRealtime();
		FakeSocket.all[0]?.drop();
		vi.advanceTimersByTime(1000);
		expect(FakeSocket.all).toHaveLength(2);
	});

	it('calls each subscriber once after a reconnect, never on the first connect', () => {
		const calls: [string, unknown][] = [];
		const reload = (name: string, payload: unknown) => calls.push([name, payload]);
		realtime.onEvent('calendar.', reload);
		// The same function under another prefix reads once.
		realtime.onEvent('records.', reload);
		const own = vi.fn();
		realtime.onEvent('', own, { resync: false });
		realtime.connectRealtime();
		last().onopen?.();
		expect(calls).toEqual([]);
		last().drop();
		vi.advanceTimersByTime(1000);
		last().onopen?.();
		expect(calls).toEqual([['calendar.', realtime.RESYNC]]);
		expect(own).not.toHaveBeenCalled();
	});

	it('one failing subscriber does not keep the others from reading', () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const after = vi.fn();
		realtime.onEvent('a.', () => {
			throw new Error('boom');
		});
		realtime.onEvent('a.', after);
		realtime.connectRealtime();
		last().say({ type: 'event', name: 'a.changed', payload: {} });
		expect(after).toHaveBeenCalledOnce();
	});

	it('doubts the session on 4401 and on a socket that never opens, not on a plain drop', () => {
		const doubt = vi.fn();
		realtime.onSessionDoubt(doubt);
		realtime.connectRealtime();
		last().onopen?.();
		last().drop(1006);
		expect(doubt).not.toHaveBeenCalled();
		vi.advanceTimersByTime(1000);
		last().onopen?.();
		last().drop(4401);
		expect(doubt).toHaveBeenCalledTimes(1);
		vi.advanceTimersByTime(1000);
		last().drop();
		expect(doubt).toHaveBeenCalledTimes(2);
	});

	it('replaces a connection that went silent, and keeps one that pings', () => {
		realtime.connectRealtime();
		last().onopen?.();
		for (let i = 0; i < 6; i++) {
			vi.advanceTimersByTime(30_000);
			last().say({ type: 'ping' });
		}
		expect(FakeSocket.all).toHaveLength(1);
		vi.advanceTimersByTime(90_000);
		expect(FakeSocket.all).toHaveLength(2);
		expect(live()).toHaveLength(1);
	});

	it('connects at once when the page comes back or the browser is online', () => {
		realtime.connectRealtime();
		last().onopen?.();
		doc.dispatchEvent(new Event('visibilitychange'));
		expect(FakeSocket.all).toHaveLength(1);
		last().drop();
		doc.dispatchEvent(new Event('visibilitychange'));
		expect(FakeSocket.all).toHaveLength(2);
		last().onopen?.();
		win.dispatchEvent(new Event('online'));
		expect(FakeSocket.all).toHaveLength(3);
		expect(live()).toHaveLength(1);
		realtime.disconnectRealtime();
		win.dispatchEvent(new Event('online'));
		expect(FakeSocket.all).toHaveLength(3);
	});
});
