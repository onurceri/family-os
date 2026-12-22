import {
	type Actor,
	AGENT_NEVER,
	assertActiveMembers,
	defineAction,
	defineEvent,
	defineJob,
	defineNotificationKind,
	defineRoute,
	FamosError,
	isFamosError,
	type MemberId,
	memberBehind,
	selfOf,
	type UnitOfWork,
} from '@famos/sdk';
import { sql } from 'kysely';
import { z } from 'zod';
import {
	CHORES_REWARDS_APPROVE,
	CHORES_VIEW,
	CompletionIdSchema,
	CreditPointsSchema,
	CreditResultSchema,
	DEFAULT_LEFT_TODAY_TIMES,
	MAX_HISTORY_ROWS,
	MemberIdSchema,
	OkSchema,
	type PointsHistory,
	PointsHistorySchema,
	type PointsOverview,
	PointsOverviewSchema,
	type PointsSettings,
	PointsSettingsSchema,
	pointsChangedPayload,
	RequestRewardSchema,
	ReversePointsSchema,
	type Reward,
	RewardDetailsSchema,
	RewardIdSchema,
	RewardResultSchema,
	RewardSchema,
	SetCollectorsSchema,
	SetGoalSchema,
	SetPointsSchema,
	SetRewardsOnSchema,
	UpdateRewardSchema,
} from '../contract/index.ts';
import {
	choresRewardsApprove,
	choresRewardsManage,
	choresUse,
	choresView,
} from './capabilities.ts';
import { choresChanged, loadChore } from './shared.ts';
import { type RewardRow, rewardsOn, SETTINGS_ROW, tables } from './store.ts';

/** Someone's points or the points settings changed: the points views reload. */
export const pointsChanged = defineEvent('chores.points.changed', pointsChangedPayload, {
	// The person, whoever decides, and displays and people who may see everyone's points.
	audience: ({ memberId }) => [{ member: memberId }, CHORES_REWARDS_APPROVE, CHORES_VIEW],
});

export const pointsDecidedKind = defineNotificationKind({
	id: 'chores.pointsDecided',
	label: 'chores:notify_kind_points_decided',
	audience: CHORES_VIEW,
});

/** Whoever may approve decides what other people earn or get, never their own. */
const needsApproval = (
	actor: Actor,
	input: { memberId: string; askFirst?: boolean },
	can: (c: string) => boolean,
) => input.askFirst === true || !can(CHORES_REWARDS_APPROVE) || selfOf(actor) === input.memberId;

const ids = (json: string | null): string[] => (json ? (JSON.parse(json) as string[]) : []);

export const rewardView = (row: RewardRow): Reward => ({
	id: row.id as Reward['id'],
	version: row.version,
	title: row.title,
	points: row.points,
	memberIds: ids(row.member_ids),
	notes: row.notes,
});

export async function balanceOf(
	db: Parameters<typeof tables>[0],
	memberId: string,
): Promise<number> {
	const row = await tables(db)
		.selectFrom('chores_points')
		.select(sql<number>`coalesce(sum(delta), 0)`.as('n'))
		.where('member_id', '=', memberId)
		.executeTakeFirst();
	return Number(row?.n ?? 0);
}

async function isCollector(db: Parameters<typeof tables>[0], memberId: string) {
	const row = await tables(db)
		.selectFrom('chores_collectors')
		.select('member_id')
		.where('member_id', '=', memberId)
		.executeTakeFirst();
	return row !== undefined;
}

async function requireOn(db: Parameters<typeof tables>[0]) {
	if (!(await rewardsOn(db))) throw new FamosError('conflict', 'rewards_off');
}

/** Takes an approved credit back (a chore that was ticked by mistake). Idempotent. */
export async function reverseCredit(uow: UnitOfWork, completionId: string): Promise<void> {
	const t = tables(uow.db);
	const credit = await t
		.selectFrom('chores_points')
		.selectAll()
		.where('completion_id', '=', completionId)
		.where('kind', '=', 'chore')
		.executeTakeFirst();
	if (!credit) return;
	const done = await t
		.selectFrom('chores_points')
		.select('id')
		.where('completion_id', '=', completionId)
		.where('kind', '=', 'reversal')
		.executeTakeFirst();
	if (done) return;
	await t
		.insertInto('chores_points')
		.values({
			id: uow.ids.next('chores_points'),
			member_id: credit.member_id,
			delta: -credit.delta,
			kind: 'reversal',
			completion_id: completionId,
			reward_id: null,
			title: credit.title,
			decided_by: selfOf(uow.actor),
			created_at: uow.clock.now(),
		})
		.execute();
	uow.emit(pointsChanged, { memberId: credit.member_id });
}

const touch = (uow: UnitOfWork) => uow.emit(choresChanged, {});

// ---------------------------------------------------------------- settings

export const setRewardsOn = defineAction({
	id: 'chores.setRewardsOn',
	draftTitle: 'chores:draft_title_set_rewards_on',
	ai: {
		agentsOnly: true,
		thing: 'chores.points',
		description: 'Turn points and rewards on or off',
	},
	title: 'Turn points and rewards on or off',
	input: SetRewardsOnSchema,
	output: SetRewardsOnSchema,
	requires: choresRewardsManage.id,
	approval: 'ai',
	async run(uow, { on }) {
		const now = uow.clock.now();
		await tables(uow.db)
			.insertInto('chores_settings')
			.values({
				id: SETTINGS_ROW,
				left_today_times: JSON.stringify(DEFAULT_LEFT_TODAY_TIMES),
				rewards_on: on ? 1 : 0,
				updated_at: now,
			})
			.onConflict((oc) => oc.column('id').doUpdateSet({ rewards_on: on ? 1 : 0, updated_at: now }))
			.execute();
		touch(uow);
		return { on };
	},
});

export const setCollectors = defineAction({
	id: 'chores.setCollectors',
	draftTitle: 'chores:draft_title_set_collectors',
	ai: { agentsOnly: true, thing: 'chores.points', description: 'Choose who collects points' },
	title: 'Choose who collects points',
	input: SetCollectorsSchema,
	output: SetCollectorsSchema,
	requires: choresRewardsManage.id,
	approval: 'ai',
	async run(uow, { memberIds }) {
		const t = tables(uow.db);
		const have = new Set(
			(await t.selectFrom('chores_collectors').select('member_id').execute()).map(
				(r) => r.member_id,
			),
		);
		const fresh = memberIds.filter((id) => !have.has(id));
		// Someone already collecting may have left the family since; only who is added has to be in it.
		await assertActiveMembers(uow, fresh, 'memberIds');
		await t
			.deleteFrom('chores_collectors')
			.where('member_id', 'not in', [...memberIds, ''])
			.execute();
		const now = uow.clock.now();
		if (fresh.length > 0)
			await t
				.insertInto('chores_collectors')
				.values(fresh.map((member_id) => ({ member_id, goal_reward_id: null, added_at: now })))
				.execute();
		touch(uow);
		return { memberIds };
	},
});

export const createReward = defineAction({
	id: 'chores.createReward',
	draftTitle: 'chores:draft_title_create_reward',
	ai: { agentsOnly: true, thing: 'chores.points', description: 'Add a reward' },
	title: 'Add a reward',
	input: RewardDetailsSchema,
	output: RewardSchema,
	requires: choresRewardsManage.id,
	approval: 'ai',
	async run(uow, input) {
		await assertActiveMembers(uow, input.memberIds, 'memberIds');
		const now = uow.clock.now();
		const row: RewardRow = {
			id: uow.ids.next('chores_reward'),
			title: input.title,
			points: input.points,
			member_ids: input.memberIds.length ? JSON.stringify(input.memberIds) : null,
			notes: input.notes || null,
			created_by: selfOf(uow.actor),
			created_at: now,
			updated_at: now,
			archived_at: null,
			version: 0,
		};
		await tables(uow.db).insertInto('chores_rewards').values(row).execute();
		touch(uow);
		return rewardView(row);
	},
});

export const updateReward = defineAction({
	id: 'chores.updateReward',
	draftTitle: 'chores:draft_title_update_reward',
	ai: { agentsOnly: true, thing: 'chores.points', description: 'Change a reward' },
	target: ({ id }) => ({
		table: 'chores_rewards',
		id,
		liveColumn: 'archived_at',
		versionColumn: 'version',
	}),
	title: 'Change a reward',
	input: UpdateRewardSchema,
	output: RewardSchema,
	requires: choresRewardsManage.id,
	approval: 'ai',
	async run(uow, { id, reward }) {
		const t = tables(uow.db);
		const found = await t
			.selectFrom('chores_rewards')
			.select(['id', 'member_ids'])
			.where('id', '=', id)
			.where('archived_at', 'is', null)
			.executeTakeFirst();
		if (!found) throw new FamosError('not_found', 'Reward not found');
		const listed = found.member_ids ? (JSON.parse(found.member_ids) as string[]) : [];
		await assertActiveMembers(
			uow,
			reward.memberIds.filter((m) => !listed.includes(m)),
			'memberIds',
		);
		await t
			.updateTable('chores_rewards')
			.set({
				title: reward.title,
				points: reward.points,
				member_ids: reward.memberIds.length ? JSON.stringify(reward.memberIds) : null,
				notes: reward.notes || null,
				updated_at: uow.clock.now(),
			})
			.where('id', '=', id)
			.execute();
		touch(uow);
		return rewardView(
			await t
				.selectFrom('chores_rewards')
				.selectAll()
				.where('id', '=', id)
				.executeTakeFirstOrThrow(),
		);
	},
});

export const archiveReward = defineAction({
	id: 'chores.archiveReward',
	draftTitle: 'chores:draft_title_archive_reward',
	ai: { agentsOnly: true, thing: 'chores.points', description: 'Remove a reward' },
	target: ({ id }) => ({ table: 'chores_rewards', id, versionColumn: 'version' }),
	title: 'Remove a reward',
	input: z.object({ id: RewardIdSchema }),
	output: OkSchema,
	requires: choresRewardsManage.id,
	approval: 'ai',
	async run(uow, { id }) {
		const t = tables(uow.db);
		const now = uow.clock.now();
		await t
			.updateTable('chores_rewards')
			.set({ archived_at: now, updated_at: now })
			.where('id', '=', id)
			.where('archived_at', 'is', null)
			.execute();
		// A goal that no longer exists is no goal.
		await t
			.updateTable('chores_collectors')
			.set({ goal_reward_id: null })
			.where('goal_reward_id', '=', id)
			.execute();
		touch(uow);
		return { ok: true as const };
	},
});

export const setPoints = defineAction({
	id: 'chores.setPoints',
	ai: { agentsOnly: true, thing: 'chores.points', description: 'Set what a chore earns' },
	target: ({ id }) => ({
		table: 'chores_chores',
		id,
		liveColumn: 'archived_at',
		versionColumn: 'version',
	}),
	title: 'Set what a chore earns',
	draftTitle: 'chores:draft_title_set_points',
	input: SetPointsSchema,
	output: z.object({ points: z.number().int().nullable() }),
	approval: { unless: 'chores.edit' },
	async run(uow, { id, points }) {
		await loadChore(uow.db, id);
		// `updated_at` stays: the planned due reminder is good only for the value it was planned with.
		await tables(uow.db)
			.updateTable('chores_chores')
			.set({ points: points || null })
			.where('id', '=', id)
			.execute();
		uow.emit(choresChanged, { choreId: id });
		return { points: points || null };
	},
});

export const setGoal = defineAction({
	id: 'chores.setGoal',
	draftTitle: 'chores:draft_title_set_goal',
	ai: {
		agentsOnly: true,
		thing: 'chores.points',
		addressToMember: true,
		description: 'Choose the reward to save for',
	},
	title: 'Choose the reward to save for',
	input: SetGoalSchema,
	output: SetGoalSchema,
	requires: choresUse.id,
	approval: 'ai',
	async run(uow, { rewardId }) {
		const self = selfOf(uow.actor);
		if (!self || !(await isCollector(uow.db, self)))
			throw new FamosError('forbidden', 'Only someone who collects points sets a goal');
		const t = tables(uow.db);
		if (rewardId) {
			const reward = await t
				.selectFrom('chores_rewards')
				.selectAll()
				.where('id', '=', rewardId)
				.where('archived_at', 'is', null)
				.executeTakeFirst();
			if (!reward) throw new FamosError('not_found', 'Reward not found');
			const only = ids(reward.member_ids);
			if (only.length > 0 && !only.includes(self))
				throw new FamosError('forbidden', 'That reward is not for you');
		}
		await t
			.updateTable('chores_collectors')
			.set({ goal_reward_id: rewardId })
			.where('member_id', '=', self)
			.execute();
		uow.emit(pointsChanged, { memberId: self });
		return { rewardId };
	},
});

// ---------------------------------------------------------------- earning and spending

export const creditPoints = defineAction({
	id: 'chores.creditPoints',
	// Points come from a tick, at the chore's own price; an agent ticks the chore instead.
	agent: AGENT_NEVER.points,
	title: 'Give points for a chore',
	draftTitle: 'chores:draft_title_credit_points',
	input: CreditPointsSchema,
	output: CreditResultSchema,
	requires: choresUse.id,
	approval: needsApproval,
	decidedBy: CHORES_REWARDS_APPROVE,
	undo: (r) =>
		r.credited
			? { actionId: 'chores.reversePoints', input: { completionId: r.completionId } }
			: null,
	async run(uow, input) {
		await requireOn(uow.db);
		// Whoever decides is never the one who earns.
		if (!uow.can(CHORES_REWARDS_APPROVE) || selfOf(uow.actor) === input.memberId)
			throw new FamosError('forbidden', 'Someone else decides your points');
		const t = tables(uow.db);
		const settled = async (credited: boolean) => ({
			completionId: input.completionId,
			credited,
			balance: await balanceOf(uow.db, input.memberId),
		});
		const earned = await t
			.selectFrom('chores_points')
			.select('id')
			.where('completion_id', '=', input.completionId)
			.where('kind', '=', 'chore')
			.executeTakeFirst();
		if (earned) return settled(true);
		const completion = await t
			.selectFrom('chores_completions')
			.select(['member_id', 'undone_at'])
			.where('id', '=', input.completionId)
			.executeTakeFirst();
		// Taken back (or never there) while it waited: nothing to give.
		if (!completion || completion.undone_at !== null || completion.member_id !== input.memberId)
			return settled(false);
		if (!(await isCollector(uow.db, input.memberId))) return settled(false);
		await t
			.insertInto('chores_points')
			.values({
				id: uow.ids.next('chores_points'),
				member_id: input.memberId,
				delta: input.points,
				kind: 'chore',
				completion_id: input.completionId,
				reward_id: null,
				title: input.title,
				decided_by: selfOf(uow.actor),
				created_at: uow.clock.now(),
			})
			.execute();
		uow.emit(pointsChanged, { memberId: input.memberId });
		await uow.notify({
			kind: pointsDecidedKind.id,
			to: { members: [input.memberId] },
			title: {
				key: 'chores:points_given_title',
				params: { title: input.title, points: input.points },
			},
			body: { key: 'chores:points_given_body' },
			url: '/chores',
			source: { kind: 'chores.points', id: input.completionId },
			dedupeKey: `chores.points:${input.completionId}`,
		});
		return settled(true);
	},
});

/** The undo of an approved credit. */
export const reversePoints = defineAction({
	id: 'chores.reversePoints',
	draftTitle: 'chores:draft_title_reverse_points',
	ai: { agentsOnly: true, thing: 'chores.points', description: 'Take points back' },
	title: 'Take points back',
	input: ReversePointsSchema,
	output: OkSchema,
	requires: choresRewardsApprove.id,
	approval: 'ai',
	async run(uow, { completionId }) {
		await reverseCredit(uow, completionId);
		return { ok: true as const };
	},
});

/** The points an outside agent may take back: each credited tick, with the handle `reversePoints` takes. */
export const creditedDone = defineAction({
	id: 'chores.creditedDone',
	title: 'Points given for chores, for the AI',
	input: z.object({}),
	output: z.object({
		credits: z.array(
			z.object({
				completionId: CompletionIdSchema,
				memberId: MemberIdSchema,
				title: z.string().describe('The chore the points were for'),
				points: z.number().int(),
			}),
		),
	}),
	readOnly: true,
	requires: choresRewardsApprove.id,
	ai: {
		thing: 'chores.points',
		label: 'chores:agent_read_credited_done',
		agentsOnly: true,
		description:
			'Lists the latest points given for chores, with who got them and the handle reversePoints takes. Use it to find one before taking points back; empty while points are off.',
	},
	async run(uow) {
		if (!(await rewardsOn(uow.db))) return { credits: [] };
		const t = tables(uow.db);
		const [earned, reversed] = await Promise.all([
			t
				.selectFrom('chores_points')
				.select(['completion_id', 'member_id', 'title', 'delta'])
				.where('kind', '=', 'chore')
				.where('completion_id', 'is not', null)
				.orderBy('created_at', 'desc')
				.orderBy('id', 'desc')
				.limit(MAX_HISTORY_ROWS)
				.execute(),
			t
				.selectFrom('chores_points')
				.select('completion_id')
				.where('kind', '=', 'reversal')
				.where('completion_id', 'is not', null)
				.execute(),
		]);
		const taken = new Set(reversed.map((r) => r.completion_id));
		return {
			credits: earned
				.filter((r) => r.completion_id !== null && !taken.has(r.completion_id))
				.map((r) => ({
					completionId: CompletionIdSchema.parse(r.completion_id),
					memberId: MemberIdSchema.parse(r.member_id),
					title: r.title,
					points: r.delta,
				})),
		};
	},
});

export const requestReward = defineAction({
	id: 'chores.requestReward',
	ai: { agentsOnly: true, thing: 'chores.points', description: 'Ask for a reward' },
	title: 'Ask for a reward',
	draftTitle: 'chores:draft_title_request_reward',
	input: RequestRewardSchema,
	output: RewardResultSchema,
	requires: choresUse.id,
	approval: needsApproval,
	decidedBy: CHORES_REWARDS_APPROVE,
	// The price and name are the reward's own when it is asked for, whoever sends them.
	resolveNames: async (ctx, input) => {
		const reward = await tables(ctx.db)
			.selectFrom('chores_rewards')
			.select(['title', 'points', 'member_ids'])
			.where('id', '=', input.rewardId)
			.where('archived_at', 'is', null)
			.executeTakeFirst();
		if (!reward) throw new FamosError('not_found', 'That reward is not there');
		const allowed = reward.member_ids ? (JSON.parse(reward.member_ids) as string[]) : null;
		if (allowed && !allowed.includes(input.memberId))
			throw new FamosError('bad_request', 'That reward is not one this person may ask for');
		return { ...input, title: reward.title, points: reward.points };
	},
	async run(uow, input) {
		await requireOn(uow.db);
		const asker = memberBehind(uow.proposer);
		if (asker !== null && asker !== input.memberId)
			throw new FamosError('forbidden', 'Ask for your own reward');
		if (!uow.can(CHORES_REWARDS_APPROVE) || selfOf(uow.actor) === input.memberId)
			throw new FamosError('forbidden', 'Someone else decides your rewards');
		if (!(await isCollector(uow.db, input.memberId)))
			throw new FamosError('forbidden', 'Only someone who collects points asks for a reward');
		const balance = await balanceOf(uow.db, input.memberId);
		// It was asked for at this price, even if the reward has changed or gone since.
		if (balance < input.points)
			throw new FamosError('conflict', 'not_enough_points', { balance, needed: input.points });
		const t = tables(uow.db);
		await t
			.insertInto('chores_points')
			.values({
				id: uow.ids.next('chores_points'),
				member_id: input.memberId,
				delta: -input.points,
				kind: 'reward',
				completion_id: null,
				reward_id: input.rewardId,
				title: input.title,
				decided_by: selfOf(uow.actor),
				created_at: uow.clock.now(),
			})
			.execute();
		await t
			.updateTable('chores_collectors')
			.set({ goal_reward_id: null })
			.where('member_id', '=', input.memberId)
			.where('goal_reward_id', '=', input.rewardId)
			.execute();
		uow.emit(pointsChanged, { memberId: input.memberId });
		await uow.notify({
			kind: pointsDecidedKind.id,
			to: { members: [input.memberId] },
			title: { key: 'chores:reward_given_title', params: { title: input.title } },
			url: '/chores',
			source: { kind: 'chores.reward', id: input.rewardId },
		});
		return { balance: balance - input.points };
	},
});

// ---------------------------------------------------------------- the tick

/**
 * Right after a tick (the job is planned in its transaction): the points the chore earns wait for
 * approval as a suggestion from the person who ticked, or are given at once when someone else who
 * may decide ticked for them.
 */
export const proposePointsJob = defineJob({
	name: 'chores.proposePoints',
	payload: z.object({
		completionId: z.string(),
		memberId: z.string(),
		tappedBy: z.string(),
		points: z.number().int(),
		title: z.string(),
		askFirst: z.boolean().optional(),
	}),
	async handle(ctx, { completionId, memberId, tappedBy, points, title, askFirst }) {
		if (!(await rewardsOn(ctx.db)) || !(await isCollector(ctx.db, memberId))) return;
		const done = await tables(ctx.db)
			.selectFrom('chores_completions')
			.select(['undone_at', 'done_at'])
			.where('id', '=', completionId)
			.executeTakeFirst();
		if (!done || done.undone_at !== null) return;
		const tapper = (await ctx.family.members()).find((m) => m.id === tappedBy);
		if (!tapper) return;
		const actor: Actor = {
			kind: 'member',
			memberId: tapper.id as MemberId,
			roleId: tapper.roleId,
		};
		try {
			await ctx.actions.invoke(
				'chores.creditPoints',
				{
					completionId,
					memberId,
					points,
					title,
					doneAt: done.done_at,
					...(askFirst && { askFirst }),
				},
				actor,
				{
					idempotencyKey: `chores.credit:${completionId}`,
					draft: {
						sourceKind: 'chores',
						sourceId: completionId,
						dedupeKey: `chores.credit:${completionId}`,
					},
				},
			);
		} catch (error) {
			// Someone who may not even suggest it (a guest) earns nothing; anything else retries.
			if (isFamosError(error) && error.code === 'forbidden') return;
			throw error;
		}
	},
});

// ---------------------------------------------------------------- reads

async function loadRewards(db: Parameters<typeof tables>[0]): Promise<Reward[]> {
	const rows = await tables(db)
		.selectFrom('chores_rewards')
		.selectAll()
		.where('archived_at', 'is', null)
		.orderBy('points')
		.orderBy('title')
		.execute();
	return rows.map(rewardView);
}

async function pointsOverview(
	db: Parameters<typeof tables>[0],
	family: { members(): Promise<readonly { id: string }[]> },
): Promise<PointsOverview> {
	if (!(await rewardsOn(db))) return { on: false, collectors: [], rewards: [] };
	const t = tables(db);
	const [collectors, sums, rewards, members] = await Promise.all([
		t.selectFrom('chores_collectors').selectAll().orderBy('added_at').execute(),
		t
			.selectFrom('chores_points')
			.select(['member_id', sql<number>`sum(delta)`.as('n')])
			.groupBy('member_id')
			.execute(),
		loadRewards(db),
		family.members(),
	]);
	const total = new Map(sums.map((s) => [s.member_id, Number(s.n)]));
	const order = new Map(members.map((m, i) => [m.id, i]));
	return {
		on: true,
		// In the family's member order, never by points.
		collectors: collectors
			.filter((c) => order.has(c.member_id))
			.toSorted((a, b) => (order.get(a.member_id) ?? 0) - (order.get(b.member_id) ?? 0))
			.map((c) => ({
				memberId: c.member_id,
				points: total.get(c.member_id) ?? 0,
				goalRewardId: c.goal_reward_id,
			})),
		rewards,
	};
}

export const getPoints = defineRoute({
	method: 'get',
	path: '/points',
	operationId: 'chores.getPoints',
	summary: 'Each collector’s points and goal, and the rewards; empty while points are off',
	requires: choresView.id,
	response: PointsOverviewSchema,
	handle: (ctx) => pointsOverview(ctx.db, ctx.family),
});

/** The same for an outside agent whose key opens points and rewards. */
export const pointsForAgents = defineAction({
	id: 'chores.points',
	title: 'Points and rewards',
	input: z.object({}),
	output: PointsOverviewSchema,
	readOnly: true,
	requires: choresView.id,
	ai: {
		thing: 'chores.points',
		label: 'chores:agent_read_points',
		agentsOnly: true,
		description:
			'Each collector’s points and goal, and the rewards with what they cost. Use it to find a reward before asking for one or changing it; empty while points are off.',
	},
	run: (uow) => pointsOverview(uow.db, uow.family),
});

export const getPointsSettings = defineRoute({
	method: 'get',
	path: '/points/settings',
	operationId: 'chores.getPointsSettings',
	summary: 'The switch, who collects points and the rewards, for the settings page',
	requires: choresRewardsManage.id,
	response: PointsSettingsSchema,
	async handle(ctx): Promise<PointsSettings> {
		const [on, collectors, rewards, members] = await Promise.all([
			rewardsOn(ctx.db),
			tables(ctx.db)
				.selectFrom('chores_collectors')
				.select('member_id')
				.orderBy('added_at')
				.execute(),
			loadRewards(ctx.db),
			ctx.family.members(),
		]);
		// Those whose role holds the approve capability, in the family's member order.
		const approvers = members
			.filter((m) =>
				ctx.access.can(
					{ kind: 'member', memberId: m.id as MemberId, roleId: m.roleId },
					CHORES_REWARDS_APPROVE,
				),
			)
			.map((m) => m.id);
		return { on, collectors: collectors.map((c) => c.member_id), rewards, approvers };
	},
});

export const getPointsHistory = defineRoute({
	method: 'get',
	path: '/points/{memberId}/history',
	operationId: 'chores.getPointsHistory',
	summary: 'One person’s approved points and rewards; others’ only for those who approve',
	requires: choresView.id,
	params: z.object({ memberId: MemberIdSchema }),
	response: PointsHistorySchema,
	async handle(ctx, { params, actor }): Promise<PointsHistory> {
		if (!(await rewardsOn(ctx.db))) throw new FamosError('not_found', 'Points are not in use');
		if (selfOf(actor) !== params.memberId && !ctx.access.can(actor, CHORES_REWARDS_APPROVE))
			throw new FamosError('forbidden', 'Only those who approve see another person’s history');
		const rows = await tables(ctx.db)
			.selectFrom('chores_points')
			.selectAll()
			.where('member_id', '=', params.memberId)
			.orderBy('created_at', 'desc')
			.orderBy('id', 'desc')
			.limit(MAX_HISTORY_ROWS)
			.execute();
		return {
			memberId: params.memberId,
			points: await balanceOf(ctx.db, params.memberId),
			entries: rows.map((r) => ({
				id: r.id,
				kind: r.kind,
				delta: r.delta,
				title: r.title,
				decidedBy: r.decided_by,
				at: r.created_at,
			})),
		};
	},
});
