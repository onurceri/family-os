import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const get = vi.fn();
vi.mock('./api', () => ({ api: { GET: get, POST: vi.fn() } }));
vi.mock('@famos/api-client', () => ({ unwrap: (value: unknown) => value }));

let notifications: typeof import('./notifications.svelte.js').notifications;

beforeEach(async () => {
	// Not compiled here: state is a plain field.
	vi.stubGlobal('$state', (value: unknown) => value);
	vi.resetModules();
	get.mockReset();
	({ notifications } = await import('./notifications.svelte.js'));
});
afterEach(() => vi.unstubAllGlobals());

describe('notification list', () => {
	it('never counts a failed read as an empty list', async () => {
		get.mockResolvedValueOnce({ error: {} });
		await notifications.load();
		expect(notifications).toMatchObject({ loaded: false, loadFailed: true });
		get.mockRejectedValueOnce(new TypeError('offline'));
		await notifications.load();
		expect(notifications).toMatchObject({ loaded: false, loadFailed: true });
		get.mockResolvedValueOnce({ data: { items: [], unread: 0 } });
		await notifications.load();
		expect(notifications).toMatchObject({ loaded: true, loadFailed: false });
	});
});
