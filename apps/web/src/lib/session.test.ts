import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const get = vi.fn();
vi.mock('./api', () => ({ api: { GET: get } }));
vi.mock('./access.svelte', () => ({ accessBook: { load: async () => {}, clear: () => {} } }));
vi.mock('./member-photo', () => ({ withPhotoUrl: (member: unknown) => member }));

let session: typeof import('./session.svelte.js').session;
let me: { data?: unknown; response: { status: number } };
let down: boolean;

beforeEach(async () => {
	vi.useFakeTimers();
	// Not compiled here: state is a plain field.
	vi.stubGlobal('$state', (value: unknown) => value);
	vi.resetModules();
	me = { data: { id: 'mem_1' }, response: { status: 200 } };
	down = false;
	get.mockImplementation(async (path: string) => {
		if (down) throw new TypeError('unreachable');
		if (path === '/api/v1/core/setup')
			return {
				data: { appVersion: '1', needsCode: false, needsSetup: false, address: null },
			};
		return me;
	});
	({ session } = await import('./session.svelte.js'));
});
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

describe('session', () => {
	it('keeps a signed-in app through a failed read, and a 401 still signs out', async () => {
		await session.refresh();
		expect(session.status).toBe('ready');
		down = true;
		await session.refresh();
		expect(session.status).toBe('ready');
		down = false;
		me = { response: { status: 502 } };
		await session.refresh();
		expect(session.status).toBe('ready');
		me = { response: { status: 401 } };
		await session.refresh();
		expect(session.status).toBe('anonymous');
	});

	it('keeps the same member object when nothing changed, so the live connection stays', async () => {
		await session.refresh();
		const first = session.me;
		me = { data: { id: 'mem_1' }, response: { status: 200 } };
		await session.refresh();
		expect(session.me).toBe(first);
		me = { data: { id: 'mem_2' }, response: { status: 200 } };
		await session.refresh();
		expect(session.me).toEqual({ id: 'mem_2' });
	});

	it('retries a first load by itself', async () => {
		down = true;
		await session.refresh();
		expect(session.status).toBe('offline');
		down = false;
		await vi.advanceTimersByTimeAsync(2000);
		expect(session.status).toBe('ready');
	});
});
