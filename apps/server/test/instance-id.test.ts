import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { silentLogger } from '@famos/adapters/runtime';
import { readInstanceId } from '@famos/core';
import { afterEach, expect, it } from 'vitest';
import { loadConfig } from '../src/config.ts';
import { migrate, openRuntime, type Runtime } from '../src/runtime.ts';
import { discoverSourceExtensions } from './support/extensions.ts';

const extensions = await discoverSourceExtensions();

let runtime: Runtime | undefined;
afterEach(async () => {
	await runtime?.close();
	runtime = undefined;
});

/** Starts the server on a data folder the way `serve` does, and says its installation id. */
async function boot(dataDir: string): Promise<string> {
	const config = await loadConfig({ FAMOS_DATA_DIR: dataDir, FAMOS_BASE_URL: 'http://localhost' });
	runtime = openRuntime(config, { extensions, logger: silentLogger, quiet: true });
	await migrate(runtime);
	await runtime.kernel.start();
	const id = await readInstanceId(runtime.kernel.ctx.db);
	await runtime.close();
	runtime = undefined;
	return id;
}

it('keeps the same id across starts on the same data, and a new installation gets its own', async () => {
	const dataDir = await mkdtemp(join(tmpdir(), 'famos-instance-'));
	const first = await boot(dataDir);
	expect(first).toMatch(
		/^instance_[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
	);
	expect(await boot(dataDir)).toBe(first);

	const other = await boot(await mkdtemp(join(tmpdir(), 'famos-instance-')));
	expect(other).not.toBe(first);
});
