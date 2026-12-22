import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { silentLogger } from '@famos/adapters/runtime';
import { DAY_MS } from '@famos/time';
import { sql } from 'kysely';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type Config, loadConfig } from '../src/config.ts';
import { createSchedulerTick, migrate, openRuntime, type Runtime } from '../src/runtime.ts';
import { fastPasswordHasher } from './fast-password.ts';

let config: Config;
let runtime: Runtime;
let now: Date;

/** A moment on this machine's clock, as the backup hour is. */
const at = (day: number, hour: number, minute = 0) => new Date(2026, 2, day, hour, minute);
const tickAt = (tick: () => Promise<void>, moment: Date) => {
	now = moment;
	return tick();
};
const scheduler = () => createSchedulerTick(runtime, () => now);
const backups = async () =>
	(await readdir(config.backupsDir).catch(() => [])).filter((n) => n.endsWith('-scheduled.tar'));
const notices = async () =>
	(
		await sql<{
			payload: string;
		}>`select payload from queue_jobs where name = 'core.notify'`.execute(runtime.handle.db)
	).rows.map((row) => JSON.parse(row.payload));
/** A file where the backups folder should be: nothing can be written. */
const breakBackups = () => writeFile(config.backupsDir, 'in the way');
const mendBackups = () => rm(config.backupsDir);

beforeEach(async () => {
	const dataDir = await mkdtemp(join(tmpdir(), 'famos-schedule-'));
	config = await loadConfig({ FAMOS_DATA_DIR: dataDir, FAMOS_BASE_URL: 'http://localhost:3000' });
	runtime = openRuntime(config, {
		extensions: [],
		logger: silentLogger,
		quiet: true,
		passwordHasher: fastPasswordHasher,
	});
	await migrate(runtime);
});
afterEach(async () => {
	await runtime.close();
});

describe('nightly backup', () => {
	it('writes one a day at or after the hour, also across restarts', async () => {
		const tick = scheduler();
		// A new server has none yet.
		await tickAt(tick, at(10, 10));
		expect(await backups()).toHaveLength(1);
		for (const moment of [at(10, 14), at(10, 23, 50), at(11, 0, 30), at(11, 2, 59)])
			await tickAt(tick, moment);
		expect(await backups()).toHaveLength(1);
		await tickAt(tick, at(11, 3));
		expect(await backups()).toHaveLength(2);
		// A restart later that morning finds last night's.
		await tickAt(scheduler(), at(11, 10));
		await tickAt(scheduler(), at(12, 2));
		expect(await backups()).toHaveLength(2);
	});

	it('makes up a night the server was off', async () => {
		await tickAt(scheduler(), at(10, 3, 5));
		await tickAt(scheduler(), at(12, 18));
		expect(await backups()).toHaveLength(2);
		await tickAt(scheduler(), at(12, 19));
		expect(await backups()).toHaveLength(2);
	});

	it('tells admins once a day about a failure and tries again less and less often', async () => {
		const tick = scheduler();
		await breakBackups();
		const enqueue = vi.spyOn(runtime.kernel.ctx, 'notify');
		await tickAt(tick, at(10, 3));
		expect(await notices()).toEqual([
			expect.objectContaining({
				kind: 'core.backupFailed',
				to: { capability: 'core.settings.manage' },
				dedupeKey: 'backup-failed:nightly:2026-3-10',
			}),
		]);
		// Every ten minutes for a day and two hours: waits of 1, 2, 4 and then 6 hours.
		for (let minute = 10; minute < 26 * 60; minute += 10) await tickAt(tick, at(10, 3, minute));
		expect(enqueue).toHaveBeenCalledTimes(7);
		expect(new Set(enqueue.mock.calls.map(([n]) => n.dedupeKey))).toEqual(
			new Set(['backup-failed:nightly:2026-3-10', 'backup-failed:nightly:2026-3-11']),
		);
		await mendBackups();
		await tickAt(tick, at(11, 12));
		expect(await backups()).toHaveLength(1);
	});

	it('never runs two rounds at once', async () => {
		const tick = scheduler();
		now = at(10, 4);
		await Promise.all([tick(), tick()]);
		expect(await backups()).toHaveLength(1);
	});

	it('prunes finished jobs daily, whether or not a backup is made', async () => {
		const prune = vi.spyOn(runtime.queue, 'pruneSucceeded');
		const tick = scheduler();
		await breakBackups();
		await tickAt(tick, at(10, 10));
		await tickAt(tick, at(10, 11));
		expect(prune).toHaveBeenCalledTimes(1);
		await tickAt(tick, new Date(at(10, 10).getTime() + DAY_MS));
		expect(prune).toHaveBeenCalledTimes(2);
	});
});
