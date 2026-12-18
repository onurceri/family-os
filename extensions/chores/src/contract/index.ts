import { idSchema, wholeRecord } from '@famos/sdk';
import { IsoDateSchema, IsoTimeSchema, RecurrenceSchema } from '@famos/time';
import { z } from 'zod';

/**
 * Chores contract: shared household work that rotates fairly. Dates are local to the family time
 * zone (`YYYY-MM-DD`); timestamps are epoch milliseconds.
 */
export const ChoreIdSchema = idSchema('chore');
export const CompletionIdSchema = idSchema('chore_done');
export const MemberIdSchema = idSchema('member');

/** Capability ids, shared with the web UI. */
export const CHORES_VIEW = 'chores.view';
export const CHORES_USE = 'chores.use';
export const CHORES_EDIT = 'chores.edit';
export const CHORES_REWARDS_MANAGE = 'chores.rewards.manage';
export const CHORES_REWARDS_APPROVE = 'chores.rewards.approve';

/**
 * Who does a chore next:
 * - `fixed`: the same person every time;
 * - `round_robin`: the next person in the list after whoever did it;
 * - `least_done`: whoever did this chore the fewest times in the last 90 days.
 */
export const ROTATIONS = ['fixed', 'round_robin', 'least_done'] as const;
export const RotationSchema = z.enum(ROTATIONS);
export type Rotation = z.infer<typeof RotationSchema>;

/** How far back `least_done` counts. */
export const LEAST_DONE_DAYS = 90;

const MemberListSchema = z
	.array(MemberIdSchema)
	.max(20)
	.refine((ids) => new Set(ids).size === ids.length, 'A person can be listed once');

/** What a chore is, without who does it. */
export const ChoreDetailsSchema = z.object({
	title: z.string().trim().min(1).max(120).describe('The chore, e.g. "Empty the dishwasher"'),
	notes: z.string().trim().max(1000).nullable().optional(),
	recurrence: RecurrenceSchema.nullable()
		.optional()
		.describe('How it repeats; omit or null for a one-off chore'),
	startDate: IsoDateSchema.describe('The first day it is due, YYYY-MM-DD, in the family time zone'),
	rotation: RotationSchema.default('fixed').describe(
		'fixed: the same person; round_robin: take turns in the listed order; least_done: whoever did it least lately',
	),
});
export type ChoreDetails = z.input<typeof ChoreDetailsSchema>;

/** What a chore earns once approved; empty or 0 earns nothing. */
export const MAX_CHORE_POINTS = 1000;
export const PointsSchema = z.number().int().min(0).max(MAX_CHORE_POINTS);

export const CreateChoreSchema = ChoreDetailsSchema.extend({
	assigneeIds: MemberListSchema.default([]).describe(
		'The people in turn order; the first one is up first. Empty means anyone',
	),
});
export type CreateChoreInput = z.input<typeof CreateChoreSchema>;

/** The whole chore as the form saves it: every field, null for one left empty. */
export const UpdateChoreSchema = z.object({
	id: ChoreIdSchema,
	chore: wholeRecord(ChoreDetailsSchema),
	onlyThisTurnOn: IsoDateSchema.optional().describe(
		'Moves only the turn that is up now to this day (YYYY-MM-DD); the repeat and the start stay as they are and the turn after it follows the repeat. Leave out to change the chore from now on',
	),
});
export type UpdateChoreInput = z.input<typeof UpdateChoreSchema>;

export const ChoreSchema = z.object({
	id: ChoreIdSchema,
	/** Counts every write of the chore and of the people in its rotation. */
	version: z.number().int(),
	title: z.string(),
	notes: z.string().nullable(),
	recurrence: RecurrenceSchema.nullable(),
	startDate: z.string(),
	/** The day it is due next; null once a one-off chore is done. */
	nextDue: z.string().nullable(),
	overdue: z.boolean(),
	rotation: RotationSchema,
	/** Who is up now; null means anyone. */
	assigneeId: z.string().nullable(),
	/** The people in rotation order. */
	assigneeIds: z.array(z.string()),
	/** What the chore earns when points are in use; null or 0: nothing. */
	points: z.number().int().nullable(),
	/** The latest completion still standing; `id` lets its doer take it back (`chores.undoDone`). */
	lastDone: z.object({ id: z.string(), memberId: z.string(), doneAt: z.number() }).nullable(),
	createdAt: z.number(),
	updatedAt: z.number(),
});
export type Chore = z.infer<typeof ChoreSchema>;

export const SetAssigneesSchema = z.object({
	id: ChoreIdSchema,
	memberIds: MemberListSchema.describe('The people in turn order; empty means anyone'),
	/** The chore's title as listed, so a reviewer reads which chore a proposal is about. */
	choreTitle: z.string().trim().max(120).optional(),
});
export const SetAssigneesResultSchema = z.object({
	chore: ChoreSchema,
	previousAssigneeIds: z.array(z.string()),
});

export const MarkDoneSchema = z.object({
	id: ChoreIdSchema,
	/** The due date the caller saw; a stale tap (already done) changes nothing. */
	dueDate: IsoDateSchema,
	/** Who did it (default: the person tapping). Someone else needs `chores.edit`. */
	doneBy: MemberIdSchema.optional(),
	/** Only for people reviewing a suggestion: which chore it is. Never stored. */
	label: z
		.string()
		.trim()
		.max(200)
		.optional()
		.describe('The chore as listed, e.g. "Empty the dishwasher"; only shown to the reviewer'),
});

/** A completion as the chore's history shows it: who and when. */
export const CompletionSchema = z.object({
	id: CompletionIdSchema,
	choreId: ChoreIdSchema,
	memberId: z.string(),
	dueDate: z.string(),
	doneAt: z.number(),
});
export type Completion = z.infer<typeof CompletionSchema>;

export const MarkDoneResultSchema = z.object({
	chore: ChoreSchema,
	/** Null when the tap changed nothing; `reason` then says why. */
	completion: CompletionSchema.nullable(),
	/**
	 * Set when nothing changed: `already_done` for a date that was done already, `stale` when the
	 * chore has moved on to another due date.
	 */
	reason: z.enum(['stale', 'already_done']).optional(),
});
export type MarkDoneResult = z.infer<typeof MarkDoneResultSchema>;

export const UndoDoneSchema = z.object({ completionId: CompletionIdSchema });

export const ChoreDetailSchema = ChoreSchema.extend({
	history: z.array(CompletionSchema.extend({ undoneAt: z.number().nullable() })),
});
export type ChoreDetail = z.infer<typeof ChoreDetailSchema>;

export const OkSchema = z.object({ ok: z.literal(true) });

export const choreChangedPayload = z.object({
	choreId: z.string().optional(),
	/** `delete`: the chore is gone for readers (archived). */
	op: z.enum(['upsert', 'delete']).optional(),
});

/**
 * Today's chores for one person, or for anyone (`memberId: null`): what was due today or is late
 * (`total`) and how much of it is done (`done`). A completion of today counts for whoever's turn it
 * was, so a ring per person stays whole after a tap.
 */
export const TodayChoresSchema = z.object({
	memberId: z.string().nullable(),
	done: z.number().int().min(0),
	total: z.number().int().min(0),
});
export type TodayChores = z.infer<typeof TodayChoresSchema>;
export const TodayByMemberSchema = z.array(TodayChoresSchema);

/** Where the app opens a chore. */
export const choreHref = (choreId: string) => `/chores/${choreId}`;

/** The most times a day the evening count may come. */
export const LEFT_TODAY_MAX_TIMES = 4;

/** When the evening count comes until the family chooses otherwise (family local time). */
export const DEFAULT_LEFT_TODAY_TIMES: string[] = ['18:00'];

/** One to four different times of day, kept in order. */
export const LeftTodayTimesSchema = z
	.array(IsoTimeSchema)
	.min(1)
	.max(LEFT_TODAY_MAX_TIMES)
	.refine((times) => new Set(times).size === times.length, 'A time can be listed once')
	.transform((times) => [...times].sort())
	.describe('Times of day as HH:MM in the family time zone');

export const SetLeftTodayTimesSchema = z.object({ times: LeftTodayTimesSchema });
export type SetLeftTodayTimesInput = z.input<typeof SetLeftTodayTimesSchema>;

export const ChoresSettingsSchema = z.object({
	leftTodayTimes: z.array(IsoTimeSchema).describe('When the evening count comes, in order'),
});
export type ChoresSettings = z.infer<typeof ChoresSettingsSchema>;

// ---------------------------------------------------------------------------------------------
// Points and rewards

export const RewardIdSchema = idSchema('chores_reward');
export const MAX_REWARD_POINTS = 10_000;

export const RewardDetailsSchema = z.object({
	title: z.string().trim().min(1).max(60).describe('The reward, e.g. "Cinema trip"'),
	points: z.number().int().min(1).max(MAX_REWARD_POINTS).describe('What it costs, in points'),
	memberIds: MemberListSchema.describe(
		'Only these people may ask for it; empty means everyone who collects points',
	),
	notes: z.string().trim().max(500).nullable().optional(),
});
export type RewardDetails = z.input<typeof RewardDetailsSchema>;

export const RewardSchema = z.object({
	id: RewardIdSchema,
	version: z.number().int(),
	title: z.string(),
	points: z.number().int(),
	/** Empty: every collector. */
	memberIds: z.array(z.string()),
	notes: z.string().nullable(),
});
export type Reward = z.infer<typeof RewardSchema>;

export const UpdateRewardSchema = z.object({
	id: RewardIdSchema,
	reward: RewardDetailsSchema.extend({ notes: z.string().trim().max(500).nullable() }),
});

export const SetRewardsOnSchema = z.object({ on: z.boolean() });
export const SetCollectorsSchema = z.object({ memberIds: MemberListSchema });
export const SetPointsSchema = z.object({
	id: ChoreIdSchema,
	points: PointsSchema.nullable(),
	choreTitle: z.string().trim().max(120).optional(),
});
export const SetGoalSchema = z.object({ rewardId: RewardIdSchema.nullable() });

export const CreditPointsSchema = z.object({
	completionId: CompletionIdSchema,
	/** Who earns them. */
	memberId: MemberIdSchema,
	/** What the chore earned when it was ticked, kept so a later change does not move it. */
	points: z.number().int().min(1).max(MAX_CHORE_POINTS),
	/** The chore as listed, shown to the one who decides and kept in the history. */
	title: z.string().trim().min(1).max(120),
	/** When it was ticked, shown beside the points that wait. */
	doneAt: z.number().int().optional(),
	/** The tick came through an AI: the points wait for a person's own decision, whoever ticked. */
	askFirst: z.boolean().optional(),
});
export type CreditPointsInput = z.infer<typeof CreditPointsSchema>;

export const RequestRewardSchema = z.object({
	rewardId: RewardIdSchema,
	memberId: MemberIdSchema,
	/** The price when it was asked for. */
	points: z.number().int().min(1).max(MAX_REWARD_POINTS),
	title: z.string().trim().min(1).max(60),
	/** What the person had when they asked, shown beside the request; the real balance decides. */
	balance: z.number().int().optional(),
});
export type RequestRewardInput = z.infer<typeof RequestRewardSchema>;

export const ReversePointsSchema = z.object({ completionId: CompletionIdSchema });

/** Where the family keeps points: the switch, who collects, what they are saving for. */
export const PointsSettingsSchema = z.object({
	on: z.boolean(),
	collectors: z.array(z.string()),
	rewards: z.array(RewardSchema),
	/** Everyone whose role may approve points, so the page can name them. */
	approvers: z.array(z.string()),
});
export type PointsSettings = z.infer<typeof PointsSettingsSchema>;

export const MemberPointsSchema = z.object({
	memberId: z.string(),
	points: z.number().int(),
	goalRewardId: z.string().nullable(),
});
export const PointsOverviewSchema = z.object({
	on: z.boolean(),
	collectors: z.array(MemberPointsSchema),
	rewards: z.array(RewardSchema),
});
export type PointsOverview = z.infer<typeof PointsOverviewSchema>;

export const PointsHistoryEntrySchema = z.object({
	id: z.string(),
	kind: z.enum(['chore', 'reward', 'reversal']),
	delta: z.number().int(),
	title: z.string(),
	decidedBy: z.string().nullable(),
	at: z.number(),
});
export const PointsHistorySchema = z.object({
	memberId: z.string(),
	points: z.number().int(),
	entries: z.array(PointsHistoryEntrySchema),
});
export type PointsHistory = z.infer<typeof PointsHistorySchema>;

export const MAX_HISTORY_ROWS = 100;

export const CreditResultSchema = z.object({
	completionId: CompletionIdSchema,
	/** False when nothing was credited (taken back, not a collector, or already credited by a reversal). */
	credited: z.boolean(),
	balance: z.number().int(),
});
export const RewardResultSchema = z.object({ balance: z.number().int() });

export const pointsChangedPayload = z.object({ memberId: z.string() });

/** The settings page. */
export const POINTS_SETTINGS_PATH = '/settings/points';
