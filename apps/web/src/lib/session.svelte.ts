import type { paths } from '@famos/api-client';
import { accessBook } from './access.svelte';
import { api } from './api';
import { withPhotoUrl } from './member-photo';
import { createRetry, isPassing } from './session-retry';

type ApiMe = paths['/api/v1/core/me']['get']['responses'][200]['content']['application/json'];
export type Member = ApiMe & { photoUrl: string | null };

async function loadMe() {
	const res = await api.GET('/api/v1/core/me');
	if (res.data) return withPhotoUrl(res.data);
	// Only a refusal means nobody is signed in; a server that fails says nothing about that.
	if (isPassing(res.response.status)) throw new Error('session unavailable');
	return null;
}

/**
 * App-wide session state. `status` drives routing in the root layout:
 * setup → first-run wizard, anonymous → sign-in, ready → the app.
 */
class Session {
	status = $state<'loading' | 'setup' | 'anonymous' | 'ready' | 'offline'>('loading');
	me = $state<Member | null>(null);
	appVersion = $state('');
	/** First-run setup asks for the one-time code from the server log. */
	setupNeedsCode = $state(false);
	/** The address FamilyOS expects to be opened at; named when a sign-in is refused for another one. */
	address = $state<string | null>(null);

	#retry = createRetry(() => void this.refresh());

	/** Whether the signed-in member's role grants a capability. The API decides; this only shapes the UI. */
	can(capability: string): boolean {
		return this.me?.capabilities.includes(capability) ?? false;
	}

	/** Extensions turned off in More → Features; their UI is hidden. */
	get disabledExtensions(): readonly string[] {
		return this.me?.disabledExtensions ?? [];
	}

	async refresh(): Promise<void> {
		try {
			const setup = await api.GET('/api/v1/core/setup');
			if (!setup.data) throw new Error('setup status unavailable');
			this.appVersion = setup.data.appVersion;
			this.setupNeedsCode = setup.data.needsCode;
			this.address = setup.data.address;
			if (setup.data.needsSetup) {
				this.me = null;
				this.status = 'setup';
				this.#retry.done();
				return;
			}
			// What the member may do is known before the app shows, so no control flashes in and out.
			const [me] = await Promise.all([loadMe(), accessBook.load()]);
			// The same answer keeps the same object: a new one reopens the live connection, and with one
			// that never opens (a proxy without WebSockets) each failure would start the next at once.
			if (JSON.stringify(me) !== JSON.stringify(this.me)) this.me = me;
			if (!me) accessBook.clear();
			this.status = me ? 'ready' : 'anonymous';
			this.#retry.done();
		} catch {
			// What is on screen stays, with its open forms; only a first load has nothing to keep.
			if (this.status === 'loading') this.status = 'offline';
			this.#retry.later();
		}
	}
}

export const session = new Session();
