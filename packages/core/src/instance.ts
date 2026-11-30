import type { DbExecutor, IdGenerator } from '@famos/sdk';
import type { CoreTables } from './tables.ts';

const KEY = 'instance';

/**
 * Makes this installation's id on the first start and leaves it alone ever after: it is kept in
 * `core_settings`, so it lives in the database and travels with its backups. It names the
 * installation to a connected app (so a changed address does not make a new one) and grants
 * nothing. Safe to run at every start.
 */
export async function ensureInstanceId(
	db: DbExecutor,
	ids: IdGenerator,
	now: number,
): Promise<string> {
	await db
		.withTables<CoreTables>()
		.insertInto('core_settings')
		.values({ key: KEY, value: ids.next('instance'), updated_at: now })
		.onConflict((oc) => oc.column('key').doNothing())
		.execute();
	return readInstanceId(db);
}

/** The installation's id (`instance_<uuidv7>`); throws if no start has made it yet. */
export async function readInstanceId(db: DbExecutor): Promise<string> {
	const row = await db
		.withTables<CoreTables>()
		.selectFrom('core_settings')
		.select('value')
		.where('key', '=', KEY)
		.executeTakeFirst();
	if (!row) throw new Error('The installation has no id: the kernel has not started');
	return row.value;
}
