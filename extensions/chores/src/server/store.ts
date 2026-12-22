import { addVersion, bumpParentVersion, type DbExecutor, type Migrations } from '@famos/sdk';
import type { Recurrence } from '@famos/time';
import { type Generated, type Selectable, sql } from 'kysely';
import {
	DEFAULT_LEFT_TODAY_TIMES,
	LeftTodayTimesSchema,
	type Rotation,
} from '../contract/index.ts';

/** Storage for chores (tables prefixed `chores_`). */
export type ChoresTables = {
	chores_chores: {
		id: string;
		title: string;
		notes: string | null;
		/** JSON of a `Recurrence`; null for a one-off chore. */
		recurrence: string | null;
		start_date: string;
		/** Null once a one-off chore is done. */
		next_due: string | null;
		rotation: Rotation;
		/** What the chore earns once approved; null or 0 earns nothing. */
		points: number | null;
		/** The day the repeat gave the open turn, when it was moved for once; else null. */
		moved_from: string | null;
		/** Who is up now; null means anyone. No foreign key. */
		assignee_id: string | null;
		created_by: string | null;
		created_at: number;
		updated_at: number;
		archived_at: number | null;
		/** Goes up by one on every write of the row (a trigger does it); what `ifMatch` compares. */
		version: Generated<number>;
	};
	/** The people in rotation order. */
	chores_assignees: {
		chore_id: string;
		member_id: string;
		position: number;
	};
	chores_completions: {
		id: string;
		chore_id: string;
		/** Who did it. */
		member_id: string;
		/** The due date it completed. */
		due_date: string;
		/** Who was up before this completion, so an undo can put it back. */
		prev_assignee_id: string | null;
		/** The chore's `moved_from` at the time, so an undo can put it back. */
		moved_from: string | null;
		done_at: number;
		undone_at: number | null;
	};
	/** A single row (`id = 'main'`). */
	chores_settings: {
		id: string;
		/** JSON array of `HH:MM` times of the evening count, in order. */
		left_today_times: string;
		/** 1 when the family uses points and rewards. */
		rewards_on: Generated<number>;
		updated_at: number;
	};
	/** The people who collect points. No foreign key to members. */
	chores_collectors: {
		member_id: string;
		/** The reward they save for; null: the cheapest they cannot yet afford. */
		goal_reward_id: string | null;
		added_at: number;
	};
	chores_rewards: {
		id: string;
		title: string;
		points: number;
		/** JSON array of member ids; null: every collector. */
		member_ids: string | null;
		notes: string | null;
		created_by: string | null;
		created_at: number;
		updated_at: number;
		archived_at: number | null;
		version: Generated<number>;
	};
	/** Approved movements only; a person's points are the sum of their `delta`. */
	chores_points: {
		id: string;
		member_id: string;
		delta: number;
		kind: 'chore' | 'reward' | 'reversal';
		/** The completion that earned it; one credit per completion. */
		completion_id: string | null;
		reward_id: string | null;
		/** What it was for, kept for the history. */
		title: string;
		decided_by: string | null;
		created_at: number;
	};
};
export type ChoreRow = Selectable<ChoresTables['chores_chores']>;
export type RewardRow = Selectable<ChoresTables['chores_rewards']>;
export type CompletionRow = ChoresTables['chores_completions'];

const rewardsMigration: Migrations[string] = {
	async up(db) {
		await sql`alter table chores_chores add column points integer`.execute(db);
		await sql`alter table chores_settings add column rewards_on integer not null default 0`.execute(
			db,
		);
		await db.schema
			.createTable('chores_collectors')
			.addColumn('member_id', 'text', (c) => c.primaryKey())
			.addColumn('goal_reward_id', 'text')
			.addColumn('added_at', 'integer', (c) => c.notNull())
			.modifyEnd(sql`strict`)
			.execute();
		await db.schema
			.createTable('chores_rewards')
			.addColumn('id', 'text', (c) => c.primaryKey())
			.addColumn('title', 'text', (c) => c.notNull())
			.addColumn('points', 'integer', (c) => c.notNull().check(sql`points > 0`))
			.addColumn('member_ids', 'text')
			.addColumn('notes', 'text')
			.addColumn('created_by', 'text')
			.addColumn('created_at', 'integer', (c) => c.notNull())
			.addColumn('updated_at', 'integer', (c) => c.notNull())
			.addColumn('archived_at', 'integer')
			.modifyEnd(sql`strict`)
			.execute();
		await addVersion(db, 'chores_rewards');
		await db.schema
			.createTable('chores_points')
			.addColumn('id', 'text', (c) => c.primaryKey())
			.addColumn('member_id', 'text', (c) => c.notNull())
			.addColumn('delta', 'integer', (c) => c.notNull())
			.addColumn('kind', 'text', (c) =>
				c.notNull().check(sql`kind in ('chore', 'reward', 'reversal')`),
			)
			.addColumn('completion_id', 'text')
			.addColumn('reward_id', 'text')
			.addColumn('title', 'text', (c) => c.notNull())
			.addColumn('decided_by', 'text')
			.addColumn('created_at', 'integer', (c) => c.notNull())
			.modifyEnd(sql`strict`)
			.execute();
		// One credit and one reversal per completion.
		await sql`create unique index chores_points_credit_idx
			on chores_points (completion_id, kind) where completion_id is not null`.execute(db);
		await db.schema
			.createIndex('chores_points_member_idx')
			.on('chores_points')
			.columns(['member_id', 'created_at'])
			.execute();
	},
};

export const migrations: Migrations = {
	'0001_init': {
		async up(db) {
			await db.schema
				.createTable('chores_chores')
				.addColumn('id', 'text', (c) => c.primaryKey())
				.addColumn('title', 'text', (c) => c.notNull())
				.addColumn('notes', 'text')
				.addColumn('recurrence', 'text')
				.addColumn('start_date', 'text', (c) => c.notNull())
				.addColumn('next_due', 'text')
				.addColumn('rotation', 'text', (c) =>
					c
						.notNull()
						.defaultTo('fixed')
						.check(sql`rotation in ('fixed', 'round_robin', 'least_done')`),
				)
				.addColumn('assignee_id', 'text')
				.addColumn('created_by', 'text')
				.addColumn('created_at', 'integer', (c) => c.notNull())
				.addColumn('updated_at', 'integer', (c) => c.notNull())
				.addColumn('archived_at', 'integer')
				.modifyEnd(sql`strict`)
				.execute();
			await db.schema
				.createIndex('chores_chores_active_idx')
				.on('chores_chores')
				.columns(['archived_at', 'next_due'])
				.execute();

			await db.schema
				.createTable('chores_assignees')
				.addColumn('chore_id', 'text', (c) =>
					c.notNull().references('chores_chores.id').onDelete('cascade'),
				)
				.addColumn('member_id', 'text', (c) => c.notNull())
				.addColumn('position', 'integer', (c) => c.notNull())
				.addPrimaryKeyConstraint('chores_assignees_pk', ['chore_id', 'member_id'])
				.modifyEnd(sql`strict`)
				.execute();

			await db.schema
				.createTable('chores_completions')
				.addColumn('id', 'text', (c) => c.primaryKey())
				.addColumn('chore_id', 'text', (c) =>
					c.notNull().references('chores_chores.id').onDelete('cascade'),
				)
				.addColumn('member_id', 'text', (c) => c.notNull())
				.addColumn('due_date', 'text', (c) => c.notNull())
				.addColumn('prev_assignee_id', 'text')
				.addColumn('done_at', 'integer', (c) => c.notNull())
				.addColumn('undone_at', 'integer')
				.modifyEnd(sql`strict`)
				.execute();
			// One live completion per chore and due date; an undone one leaves room for a new one.
			await sql`create unique index chores_completions_live_idx
				on chores_completions (chore_id, due_date) where undone_at is null`.execute(db);
			await db.schema
				.createIndex('chores_completions_member_idx')
				.on('chores_completions')
				.columns(['member_id', 'done_at'])
				.execute();
		},
	},
	'0002_versions': {
		async up(db) {
			await addVersion(db, 'chores_chores');
			// A chore shows its people in turn order and its latest completion.
			await bumpParentVersion(db, {
				parent: 'chores_chores',
				child: 'chores_assignees',
				childKey: 'chore_id',
			});
			await bumpParentVersion(db, {
				parent: 'chores_chores',
				child: 'chores_completions',
				childKey: 'chore_id',
			});
		},
	},
	'0003_settings': {
		async up(db) {
			await db.schema
				.createTable('chores_settings')
				.addColumn('id', 'text', (c) => c.primaryKey())
				.addColumn('left_today_times', 'text', (c) => c.notNull())
				.addColumn('updated_at', 'integer', (c) => c.notNull())
				.modifyEnd(sql`strict`)
				.execute();
		},
	},
	'0004_rewards': rewardsMigration,
	'0005_moved_turn': {
		async up(db) {
			await sql`alter table chores_chores add column moved_from text`.execute(db);
			await sql`alter table chores_completions add column moved_from text`.execute(db);
		},
	},
};

export const tables = (db: DbExecutor) => db.withTables<ChoresTables>();

export const parseRecurrence = (row: Pick<ChoreRow, 'recurrence'>): Recurrence | null =>
	row.recurrence ? (JSON.parse(row.recurrence) as Recurrence) : null;

/** The id of the one settings row. */
export const SETTINGS_ROW = 'main';

/** The times of the evening count: what the family saved, else the default. */
export async function loadLeftTodayTimes(db: DbExecutor): Promise<string[]> {
	const row = await tables(db)
		.selectFrom('chores_settings')
		.select('left_today_times')
		.where('id', '=', SETTINGS_ROW)
		.executeTakeFirst();
	if (!row) return DEFAULT_LEFT_TODAY_TIMES;
	const parsed = LeftTodayTimesSchema.safeParse(JSON.parse(row.left_today_times));
	return parsed.success ? parsed.data : DEFAULT_LEFT_TODAY_TIMES;
}

export const POINTS_MAX_HISTORY = 100;

/** Whether the family uses points and rewards. */
export async function rewardsOn(db: DbExecutor): Promise<boolean> {
	const row = await tables(db)
		.selectFrom('chores_settings')
		.select('rewards_on')
		.where('id', '=', SETTINGS_ROW)
		.executeTakeFirst();
	return row?.rewards_on === 1;
}
