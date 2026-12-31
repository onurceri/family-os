import type { DbExecutor, Migrations } from '@famos/sdk';
import { sql } from 'kysely';
import {
	type BatterySettings,
	BatterySettingsSchema,
	DEFAULT_SETTINGS,
} from '../contract/index.ts';

export type BatteryTables = {
	/** A single row (`id = 'main'`): the settings as JSON, validated by `BatterySettingsSchema`. */
	battery_settings: {
		id: string;
		data: string;
		updated_at: number;
	};
};

export const migrations: Migrations = {
	'0001_init': {
		async up(db) {
			await db.schema
				.createTable('battery_settings')
				.addColumn('id', 'text', (c) => c.primaryKey())
				.addColumn('data', 'text', (c) => c.notNull())
				.addColumn('updated_at', 'integer', (c) => c.notNull())
				.modifyEnd(sql`strict`)
				.execute();
		},
	},
};

const ROW_ID = 'main';

/** The settings (defaults when nothing was saved yet). */
export async function loadSettings(db: DbExecutor): Promise<BatterySettings> {
	const row = await db
		.withTables<BatteryTables>()
		.selectFrom('battery_settings')
		.select('data')
		.where('id', '=', ROW_ID)
		.executeTakeFirst();
	if (!row) return DEFAULT_SETTINGS;
	const parsed = BatterySettingsSchema.safeParse(JSON.parse(row.data));
	return parsed.success ? parsed.data : DEFAULT_SETTINGS;
}

export async function saveSettings(
	db: DbExecutor,
	settings: BatterySettings,
	now: number,
): Promise<void> {
	const data = JSON.stringify(settings);
	await db
		.withTables<BatteryTables>()
		.insertInto('battery_settings')
		.values({ id: ROW_ID, data, updated_at: now })
		.onConflict((oc) => oc.column('id').doUpdateSet({ data, updated_at: now }))
		.execute();
}
