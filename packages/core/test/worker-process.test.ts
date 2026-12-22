import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineJob } from '@famos/sdk';
import { expect, it } from 'vitest';
import { z } from 'zod';
import { createTestKernel, defineTestExtension } from './harness.ts';

it('a worker in its own process sees what the API process changed', async () => {
	const ran: string[] = [];
	const extension = defineTestExtension({
		id: 'apart',
		jobs: [
			defineJob({
				name: 'apart.run',
				payload: z.object({}),
				async handle() {
					ran.push('run');
				},
			}),
		],
	});
	const dir = await mkdtemp(join(tmpdir(), 'famos-roles-'));
	const dbPath = join(dir, 'famos.db');
	// Two kernels with a connection and an event bus each, as two processes have.
	const api = await createTestKernel({ extensions: [extension], dbPath });
	const worker = await createTestKernel({ extensions: [extension], dbPath });
	try {
		worker.followOtherProcesses();
		await worker.worker.drain();
		const { actor } = await api.member('admin');
		const turn = (enabled: boolean) =>
			api.runner.invoke('core.setFeatureEnabled', { extensionId: 'apart', enabled }, actor);

		await turn(false);
		await api.ctx.enqueue('apart.run', {});
		await worker.worker.drain();
		expect(ran).toEqual([]);
		expect(worker.features.isOn('apart')).toBe(false);

		await turn(true);
		await worker.worker.drain();
		expect(ran).toEqual(['run']);

		await api.runner.invoke('core.setAiAreaAccess', { extensionId: 'apart', access: 'off' }, actor);
		await worker.worker.drain();
		expect(worker.aiAreas.access('apart')).toBe('off');
	} finally {
		await worker.close();
		await api.close();
		await rm(dir, { recursive: true, force: true });
	}
});
