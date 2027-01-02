/**
 * One WebSocket to /api/v1/ws. The server pushes `{ type: 'event', name, payload }` after commits;
 * payloads carry IDs only, so listeners refetch what they show. It also says `{ type: 'ping' }`
 * twice a minute, so a connection that died without a word (a phone asleep, another network) is
 * noticed here by its silence.
 */
import { forgetSharedReads } from '@famos/ui/famos';

type Listener = (name: string, payload: unknown) => void;

/**
 * The payload of the call every subscriber gets after a reconnect: events pushed while the socket
 * was closed were missed, so whoever reloads on an event reloads now. It names no thing (`name` is
 * the subscribed prefix). A handler that acts on the event itself, not only reads again, checks for
 * this very object and does nothing.
 */
export const RESYNC: Readonly<Record<string, never>> = Object.freeze({});

/** Silence after which an open connection counts as dead: the server pings every 30 seconds. */
const STALE_MS = 75_000;
const WATCH_MS = 15_000;
/** The server's close code for a socket whose session or device changed or ended. */
const SESSION_ENDED = 4401;

type Subscription = { prefix: string; handler: Listener; resync: boolean };

const subscriptions = new Set<Subscription>();
/**
 * Called whenever the socket reconnects. Not on the first connect: it opens together with the first
 * reads, which already see everything, so reading again would only read twice.
 */
const resyncers = new Set<() => void>();
/** Called when the server ended the socket for the session's sake, or will not open one. */
const doubters = new Set<() => void>();
let socket: WebSocket | undefined;
/** The pending reconnect, so a disconnect can cancel it. */
let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
let watchTimer: ReturnType<typeof setInterval> | undefined;
let retry = 0;
let stopped = true;
/** Whether the socket has been open since `connectRealtime`. */
let connectedOnce = false;
/** Whether an attempt failed before that: the app opened without a connection. */
let missedStart = false;
/** When the current socket was made or last heard from. */
let heardAt = 0;

function safely(run: () => void): void {
	try {
		run();
	} catch (error) {
		// One subscriber's failure must not keep the others from hearing.
		console.error(error);
	}
}

/** Calls every subscriber once, however many prefixes it subscribed with the same function. */
function resync(): void {
	// Changes may have been missed while the socket was closed: no read may join an old one.
	forgetSharedReads();
	for (const r of resyncers) safely(r);
	const called = new Set<Listener>();
	for (const s of subscriptions) {
		if (!s.resync || called.has(s.handler)) continue;
		called.add(s.handler);
		safely(() => s.handler(s.prefix, RESYNC));
	}
}

function open() {
	reconnectTimer = undefined;
	// Never two sockets: one open or opening is the connection.
	if (stopped || socket) return;
	const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/v1/ws`;
	const own = new WebSocket(url);
	socket = own;
	heardAt = Date.now();
	let opened = false;
	own.onopen = () => {
		// A socket that was given up on may still open late.
		if (socket !== own) return;
		opened = true;
		retry = 0;
		heardAt = Date.now();
		if (connectedOnce || missedStart) resync();
		connectedOnce = true;
		missedStart = false;
	};
	own.onmessage = (message) => {
		if (socket !== own) return;
		heardAt = Date.now();
		try {
			const data = JSON.parse(String(message.data)) as {
				type: string;
				name?: string;
				payload?: unknown;
			};
			if (data.type === 'event' && data.name) {
				const name = data.name;
				// Reads that left before this change must not answer those who reload because of it.
				forgetSharedReads();
				for (const s of subscriptions) {
					if (name.startsWith(s.prefix)) safely(() => s.handler(name, data.payload));
				}
			}
		} catch {
			// ignore malformed messages
		}
	};
	own.onclose = (event) => {
		// A socket that was replaced or stopped is not the connection any more.
		if (socket !== own) return;
		socket = undefined;
		if (stopped) return;
		if (!opened && !connectedOnce) missedStart = true;
		const delay = Math.min(30_000, 1000 * 2 ** retry++);
		reconnectTimer = setTimeout(open, delay);
		// A refused upgrade says no more than "closed", so a session that ended while the socket
		// was down only shows as one that never opens.
		if (event?.code === SESSION_ENDED || !opened) for (const d of doubters) safely(d);
	};
}

/** Drops the current socket, or the wait for the next one, and connects now. */
function reopen(): void {
	if (stopped) return;
	clearTimeout(reconnectTimer);
	const old = socket;
	socket = undefined;
	// A dead connection may take minutes to report its close: nothing waits for it.
	old?.close();
	retry = 0;
	open();
}

const silent = () => Date.now() - heardAt > STALE_MS;

/** The page came to the front: connect now if waiting to, or if the connection went quiet. */
function onVisible(): void {
	if (document.visibilityState === 'visible' && (!socket || silent())) reopen();
}

/** The browser is back on a network: the connection it had is likely dead. */
function onOnline(): void {
	reopen();
}

export function connectRealtime(): () => void {
	if (!stopped) return disconnectRealtime;
	stopped = false;
	connectedOnce = false;
	missedStart = false;
	retry = 0;
	open();
	watchTimer = setInterval(() => {
		if (socket && silent()) reopen();
	}, WATCH_MS);
	globalThis.document?.addEventListener('visibilitychange', onVisible);
	globalThis.window?.addEventListener('online', onOnline);
	return disconnectRealtime;
}

export function disconnectRealtime(): void {
	stopped = true;
	clearTimeout(reconnectTimer);
	reconnectTimer = undefined;
	clearInterval(watchTimer);
	globalThis.document?.removeEventListener('visibilitychange', onVisible);
	globalThis.window?.removeEventListener('online', onOnline);
	const closing = socket;
	socket = undefined;
	closing?.close();
}

/**
 * Subscribes to events whose name starts with `prefix`. Returns an unsubscribe function. The
 * handler is also called after a reconnect, with `RESYNC`; `resync: false` leaves that out, for a
 * subscriber that catches up through `onReconnect` instead.
 */
export function onEvent(
	prefix: string,
	handler: Listener,
	options?: { resync?: boolean },
): () => void {
	const subscription = { prefix, handler, resync: options?.resync ?? true };
	subscriptions.add(subscription);
	return () => subscriptions.delete(subscription);
}

/** Runs `handler` after every reconnect, to catch up on events missed meanwhile. */
export function onReconnect(handler: () => void): () => void {
	resyncers.add(handler);
	return () => resyncers.delete(handler);
}

/**
 * Runs `handler` when the session may have ended: the server closed the socket for it, or the
 * socket would not open. The handler reads the session again.
 */
export function onSessionDoubt(handler: () => void): () => void {
	doubters.add(handler);
	return () => doubters.delete(handler);
}
