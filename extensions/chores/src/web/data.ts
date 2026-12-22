import { draftClient, unwrap } from '@famos/api-client';
import type { AppContext } from '@famos/ui/app';
import { sharedRead } from '@famos/ui/famos';
import type {
	Chore,
	CreateChoreInput,
	MarkDoneResult,
	PointsHistory,
	PointsOverview,
	PointsSettings,
	RequestRewardInput,
	RewardDetails,
	TodayChores,
	UpdateChoreInput,
} from '../contract/index.js';
import { api } from './api.js';
import type { Outcome } from './save.js';

/** Chores API calls, all through the generated client. */
export type { Outcome };

export const loadChores = async (): Promise<Chore[]> =>
	unwrap(await api.GET('/api/v1/chores/chores')) as Chore[];

/** Today's chores per person (`null`: anyone), as the rings on Today count them. */
export const loadTodayByMember = (): Promise<TodayChores[]> =>
	sharedRead('/api/v1/chores/today', async () => unwrap(await api.GET('/api/v1/chores/today')));

/**
 * Ticks a chore off for the signed-in person, or for its assignee when an editor taps.
 * The tap is kept on this device without a connection. Returns the result, 'queued', or null
 * when the tap changed nothing.
 */
export async function markDone(
	app: Pick<AppContext, 'runAction' | 'can'>,
	chore: Chore,
	label: string,
): Promise<MarkDoneResult | 'queued' | null> {
	if (!chore.nextDue) return null;
	// Someone who can edit may tick off another person's turn: it counts for the one whose turn it
	// was, so the rotation and "least done" stay fair. Otherwise it counts for the person tapping.
	const doneBy = app.can('chores.edit') ? (chore.assigneeId ?? undefined) : undefined;
	const result = await app.runAction<MarkDoneResult>(
		'chores.markDone',
		{ id: chore.id, dueDate: chore.nextDue, ...(doneBy && { doneBy }) },
		{ offline: true, label },
	);
	if (result.queued) return 'queued';
	return result.status === 'applied' ? result.output : null;
}

export const undoDone = async (
	app: Pick<AppContext, 'runAction'>,
	completionId: string,
	label: string,
): Promise<Outcome> => {
	const result = await app.runAction('chores.undoDone', { completionId }, { offline: true, label });
	return result.queued ? 'queued' : result.status;
};

export async function createChore(
	input: CreateChoreInput,
): Promise<{ outcome: Outcome; id: string | null }> {
	const result = unwrap(await api.POST('/api/v1/actions/chores.createChore', { body: input }));
	return { outcome: result.status, id: result.status === 'applied' ? result.output.id : null };
}

/** With the chore's version as the form opened, someone else's change since is never overwritten. */
export async function updateChore(
	input: UpdateChoreInput,
	version?: number,
): Promise<{ outcome: Outcome; chore: Chore | null }> {
	const result = unwrap(
		await api.POST('/api/v1/actions/chores.updateChore', {
			body: input,
			...(version !== undefined && { headers: { 'if-match': String(version) } }),
		}),
	);
	return {
		outcome: result.status,
		chore: result.status === 'applied' ? (result.output as Chore) : null,
	};
}

export async function setAssignees(
	id: string,
	memberIds: string[],
): Promise<{ outcome: Outcome; chore: Chore | null }> {
	const result = unwrap(
		await api.POST('/api/v1/actions/chores.setAssignees', { body: { id, memberIds } }),
	);
	return {
		outcome: result.status,
		chore: result.status === 'applied' ? (result.output.chore as Chore) : null,
	};
}

export const archiveChore = async (id: string): Promise<Outcome> =>
	unwrap(await api.POST('/api/v1/actions/chores.archiveChore', { body: { id } })).status;

// Points and rewards

export const loadPoints = async (): Promise<PointsOverview> =>
	unwrap(await api.GET('/api/v1/chores/points')) as PointsOverview;

export const loadPointsSettings = async (): Promise<PointsSettings> =>
	unwrap(await api.GET('/api/v1/chores/points/settings')) as PointsSettings;

export const loadHistory = async (memberId: string): Promise<PointsHistory> =>
	unwrap(
		await api.GET('/api/v1/chores/points/{memberId}/history', {
			params: { path: { memberId } },
		}),
	) as PointsHistory;

/** A line the history shows for points or a reward someone said no to. */
export interface Declined {
	id: string;
	kind: 'chore' | 'reward';
	title: string;
	points: number;
	decidedBy: string | null;
	at: number;
}

/**
 * What was said no to, from the suggestions the server keeps for a while: those the person who
 * decided turned down, not those taken back with the tick. The server shows each person only
 * what they may see.
 */
export async function loadDeclined(memberId: string): Promise<Declined[]> {
	const list = unwrap(
		await api.GET('/api/v1/core/drafts', {
			params: { query: { status: 'rejected', limit: 200 } },
		}),
	);
	const out: Declined[] = [];
	for (const d of list) {
		const input = (d.editedInput ?? d.input) as {
			memberId?: string;
			title?: string;
			points?: number;
		};
		const credit = d.actionId === 'chores.creditPoints';
		if (!credit && d.actionId !== 'chores.requestReward') continue;
		if (d.reason || input.memberId !== memberId || typeof input.points !== 'number') continue;
		out.push({
			id: d.id,
			kind: credit ? 'chore' : 'reward',
			title: input.title ?? '',
			points: input.points,
			decidedBy: d.decidedBy,
			at: d.decidedAt ?? d.createdAt,
		});
	}
	return out;
}

const act = async (action: string, body: unknown): Promise<Outcome> =>
	(
		unwrap(
			await api.POST(`/api/v1/actions/${action}` as '/api/v1/actions/chores.setRewardsOn', {
				body: body as { on: boolean },
			}),
		) as { status: Outcome }
	).status;

export const setRewardsOn = (on: boolean) => act('chores.setRewardsOn', { on });
export const setCollectors = (memberIds: string[]) => act('chores.setCollectors', { memberIds });
export const createReward = (reward: RewardDetails) => act('chores.createReward', reward);
export const updateReward = (id: string, reward: RewardDetails & { notes: string | null }) =>
	act('chores.updateReward', { id, reward });
export const archiveReward = (id: string) => act('chores.archiveReward', { id });
export const setPoints = (id: string, points: number | null) =>
	act('chores.setPoints', { id, points });
export const setGoal = (rewardId: string | null) => act('chores.setGoal', { rewardId });
/** Asks for a reward; a waiting request carries its draft id so it can be withdrawn. */
export async function requestReward(
	input: RequestRewardInput,
): Promise<{ outcome: Outcome; draftId: string | null }> {
	const result = unwrap(
		await api.POST('/api/v1/actions/chores.requestReward', { body: input }),
	) as { status: Outcome; draftId?: string };
	return { outcome: result.status, draftId: result.draftId ?? null };
}

/** The calls on a waiting suggestion (approve, reject). */
export const drafts = draftClient(api);
