/** A failed read of the session that says nothing about who is signed in: worth asking again. */
export function isPassing(status: number): boolean {
	return status >= 500 || status === 408 || status === 429;
}

const FIRST_MS = 2_000;
const LONGEST_MS = 30_000;

/**
 * Asks again after a failure: with a growing wait, and at once when the browser is back online or
 * the page comes to the front. `later` after each failure, `done` after a success.
 */
export function createRetry(
	run: () => void,
	window_: EventTarget | undefined = globalThis.window,
	document_: (EventTarget & { visibilityState?: string }) | undefined = globalThis.document,
) {
	let timer: ReturnType<typeof setTimeout> | undefined;
	let failures = 0;
	let listening = false;

	function now(): void {
		stop();
		run();
	}
	function visible(): void {
		if (document_?.visibilityState === 'visible') now();
	}
	function stop(): void {
		clearTimeout(timer);
		timer = undefined;
		if (!listening) return;
		listening = false;
		window_?.removeEventListener('online', now);
		document_?.removeEventListener('visibilitychange', visible);
	}

	return {
		later(): void {
			clearTimeout(timer);
			timer = setTimeout(now, Math.min(LONGEST_MS, FIRST_MS * 2 ** failures++));
			if (listening) return;
			listening = true;
			window_?.addEventListener('online', now);
			document_?.addEventListener('visibilitychange', visible);
		},
		done(): void {
			failures = 0;
			stop();
		},
	};
}
