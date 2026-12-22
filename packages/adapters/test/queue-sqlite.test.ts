import { openDatabase, runMigrations } from '@famos/db';
import { expect, it } from 'vitest';
import { createSqliteQueue, queueMigrations } from '../src/queue-sqlite/index.ts';
import { uuidv7Ids } from '../src/runtime/index.ts';

it('looks a dedupe key up through its partial index', async () => {
	const handle = openDatabase({ path: ':memory:' });
	try {
		await runMigrations(handle.db, [{ scope: 'queue', migrations: queueMigrations }]);
		const queue = createSqliteQueue({ db: handle.db, clock: { now: () => 1 }, ids: uuidv7Ids });
		const statements: string[] = [];
		const prepare = handle.sqlite.prepare.bind(handle.sqlite);
		handle.sqlite.prepare = ((source: string) => {
			statements.push(source);
			return prepare(source);
		}) as typeof handle.sqlite.prepare;
		await queue.enqueue(handle.db, 'test.a', {}, { dedupeKey: 'k' });
		const lookup = statements.find((source) => source.startsWith('select'));
		if (!lookup) throw new Error('expected a lookup');
		const plan = prepare(`explain query plan ${lookup}`).all('k') as { detail: string }[];
		expect(plan.map((step) => step.detail).join()).toContain('queue_jobs_dedupe_idx');
	} finally {
		await handle.close();
	}
});
