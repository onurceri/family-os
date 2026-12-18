import { createTestKernel } from '@famos/testing';
import { describe, expect, it } from 'vitest';
import { discoverSourceExtensions } from './support/extensions.ts';

const extensions = await discoverSourceExtensions();

/**
 * Every action a person can reach is meant for agents too, or says why not: an agent can then do
 * whatever the family lets it do without opening the app, and a new action cannot be left out by
 * accident.
 */
describe('agent posture', () => {
	it('every action carries AI hints or the reason no agent may do it', async () => {
		const k = await createTestKernel({ extensions });
		try {
			const contexts = new Set(k.registry.extensions.flatMap((e) => [e.ai?.context ?? []].flat()));
			const missing = [...k.registry.actions.values()]
				.filter((def) => def.expose !== 'internal')
				.filter((def) => !def.ai && !def.agent && !contexts.has(def.id))
				.map((def) => def.id)
				.sort();
			expect(missing).toEqual([]);
		} finally {
			await k.close();
		}
	});

	it('an action an agent may apply at once can be taken back', async () => {
		const k = await createTestKernel({ extensions });
		try {
			const direct = [...k.registry.actions.values()].filter((def) => def.ai?.direct);
			expect(direct.filter((def) => !def.undo).map((def) => def.id)).toEqual([]);
			expect(direct.filter((def) => def.agent).map((def) => def.id)).toEqual([]);
		} finally {
			await k.close();
		}
	});
});
