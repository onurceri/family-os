import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@famos/ui/famos', () => ({
	beginWork: () => () => {},
	forgetSharedReads: () => {},
	pendingWork: { current: 0 },
}));

afterEach(() => vi.unstubAllGlobals());

describe('netActivity', () => {
	it('says when a request to this server was answered 401', async () => {
		vi.stubGlobal('$state', (value: unknown) => value);
		vi.stubGlobal('location', new URL('http://famos.local/calendar'));
		let status = 200;
		vi.stubGlobal('window', { fetch: async () => new Response(null, { status }) });
		const { netActivity } = await import('./net-activity.svelte.js');
		const signedOut = vi.fn();
		netActivity.onUnauthenticated = signedOut;
		netActivity.install();

		await window.fetch('/api/v1/core/me');
		status = 401;
		await window.fetch('/api/auth/sign-in/email', { method: 'POST' });
		await window.fetch('https://elsewhere.example/api/v1/x');
		await new Promise((resolve) => setTimeout(resolve));
		expect(signedOut).toHaveBeenCalledTimes(0);

		await window.fetch('/api/v1/calendar/events');
		await new Promise((resolve) => setTimeout(resolve));
		expect(signedOut).toHaveBeenCalledTimes(1);
	});
});
