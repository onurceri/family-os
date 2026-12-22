import { afterEach, beforeEach, expect, it } from 'vitest';
import { PRUNE_CHANGES_JOB } from '../src/changes.ts';
import { EXPIRE_JOB } from '../src/draft-expiry.ts';
import { PRUNE_JOB } from '../src/idempotency.ts';
import { OAUTH_CLEANUP_JOB } from '../src/oauth/cleanup.ts';
import { PRUNE_HISTORY_JOB } from '../src/retention.ts';
import { createTestKernel, type TestKernel } from './harness.ts';

let k: TestKernel;
beforeEach(async () => {
	k = await createTestKernel();
});
afterEach(() => k.close());

it.each([
	[PRUNE_JOB, 'core_idempotency'],
	[PRUNE_CHANGES_JOB, 'core_changes'],
	[PRUNE_HISTORY_JOB, 'core_drafts'],
	[OAUTH_CLEANUP_JOB, 'core_oauth_codes'],
	[EXPIRE_JOB, 'core_drafts'],
])('%s has its next run planned even when a run fails', async (name, table) => {
	// Only the run under test, not what the start planned.
	k.sqlite.prepare('delete from queue_jobs').run();
	k.sqlite.exec(`alter table ${table} rename to gone`);
	await k.ctx.enqueue(name, {});
	await k.worker.drain();
	const jobs = k.sqlite
		.prepare('select last_error, run_at from queue_jobs where name = ? order by created_at, id')
		.all(name) as { last_error: string | null; run_at: number }[];
	expect(jobs.some((job) => job.last_error !== null)).toBe(true);
	expect(jobs.filter((job) => job.last_error === null)).toHaveLength(1);
	expect(jobs.find((job) => job.last_error === null)?.run_at).toBeGreaterThan(k.clock.now());
});
