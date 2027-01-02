import { unwrap } from '@famos/api-client';
import { sharedRead } from '@famos/ui/famos';
import { api } from './api.js';

/**
 * Whether the AI can read what is added (null: not known, as when the answer failed). One read
 * for the note under the box and every capture that says it was not read.
 */
export async function loadAiReading(): Promise<boolean | null> {
	try {
		return (
			await sharedRead('/api/v1/ai/available', async () =>
				unwrap(await api.GET('/api/v1/ai/available')),
			)
		).reading;
	} catch {
		return null;
	}
}

/** Whether an AI feature is switched off right now (false when that cannot be told). */
export async function loadAiOff(feature: string): Promise<boolean> {
	try {
		const { on, off } = unwrap(await api.GET('/api/v1/ai/available'));
		return !on || off.includes(feature);
	} catch {
		return false;
	}
}
