import type { Actor, MemberId } from '@famos/sdk';
import { expect, it } from 'vitest';
import { createTestKernel } from './harness.ts';

it('repeating a key answers that a directly granted change was applied', async () => {
	const k = await createTestKernel();
	try {
		const { member } = await k.member('admin');
		const agent: Actor = {
			kind: 'ai',
			mode: 'agent',
			source: 'mcp',
			onBehalfOf: member.id as MemberId,
			roleId: 'admin',
			grants: { core: 'direct' },
		};
		const call = () =>
			k.runner.invoke('core.setMyTheme', { theme: null }, agent, { idempotencyKey: 'once' });
		const first = await call();
		expect(first.status).toBe('applied');
		expect(await call()).toEqual(first);
	} finally {
		await k.close();
	}
});
