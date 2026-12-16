import type { DbExecutor } from '@famos/sdk';
import { ALARM_TRIES, ALARM_WAIT_MS, type AlarmTries } from '../contract/index.ts';
import { tables } from './store.ts';

/**
 * Wrong alarm codes in a row, per alarm panel: after `ALARM_TRIES` FamilyOS sends no code to that
 * alarm for `ALARM_WAIT_MS`, so a code cannot be guessed through FamilyOS. The code is never here.
 */

/** How many codes may still be tried on an alarm at `now`, and until when FamilyOS waits. */
export async function triesOf(db: DbExecutor, itemId: string, now: number): Promise<AlarmTries> {
	const row = await tables(db)
		.selectFrom('homeassistant_alarm_tries')
		.selectAll()
		.where('item_id', '=', itemId)
		.executeTakeFirst();
	if (!row) return { left: ALARM_TRIES, waitUntil: null };
	if (row.wait_until !== null && row.wait_until > now)
		return { left: 0, waitUntil: row.wait_until };
	return { left: Math.max(0, ALARM_TRIES - row.failures), waitUntil: null };
}

/** One more wrong code; the last allowed one starts the wait. Returns what is left after it. */
export async function noteWrongCode(
	db: DbExecutor,
	itemId: string,
	now: number,
): Promise<AlarmTries> {
	const before = await triesOf(db, itemId, now);
	const failures = ALARM_TRIES - before.left + 1;
	const waits = failures >= ALARM_TRIES;
	const row = {
		failures: waits ? 0 : failures,
		wait_until: waits ? now + ALARM_WAIT_MS : null,
		updated_at: now,
	};
	await tables(db)
		.insertInto('homeassistant_alarm_tries')
		.values({ item_id: itemId, ...row })
		.onConflict((c) => c.column('item_id').doUpdateSet(row))
		.execute();
	return waits
		? { left: 0, waitUntil: row.wait_until }
		: { left: ALARM_TRIES - failures, waitUntil: null };
}

/** A code Home Assistant took: the count starts again. */
export async function noteRightCode(db: DbExecutor, itemId: string): Promise<void> {
	await tables(db).deleteFrom('homeassistant_alarm_tries').where('item_id', '=', itemId).execute();
}
