import type { Reward } from '../contract/index.js';

/** The rewards a person may ask for, cheapest first. */
export const rewardsFor = (rewards: readonly Reward[], memberId: string): Reward[] =>
	rewards
		.filter((r) => r.memberIds.length === 0 || r.memberIds.includes(memberId))
		.toSorted((a, b) => a.points - b.points || a.title.localeCompare(b.title));

export interface GoalState {
	reward: Reward | null;
	/** 0 to 100: how much of the goal the points cover. */
	percent: number;
	/** Points still missing; 0 when there is enough. */
	toGo: number;
	enough: boolean;
}

/**
 * What a person is saving for: the reward they chose, else the cheapest they cannot yet afford.
 * With nothing left to save for there is no goal and no bar.
 */
export function goalOf(
	points: number,
	goalRewardId: string | null,
	rewards: readonly Reward[],
	memberId: string,
): GoalState {
	const mine = rewardsFor(rewards, memberId);
	const reward =
		mine.find((r) => r.id === goalRewardId) ?? mine.find((r) => r.points > points) ?? null;
	if (!reward) return { reward: null, percent: 0, toGo: 0, enough: false };
	const toGo = Math.max(0, reward.points - points);
	return {
		reward,
		percent: Math.max(0, Math.min(100, Math.round((Math.max(points, 0) / reward.points) * 100))),
		toGo,
		enough: toGo === 0,
	};
}

/** What the waiting suggestions of one person hold: points to come, and points set aside. */
export function waitingOf(
	changes: readonly { actionId: string; input: unknown }[],
	memberId: string,
): {
	credits: { title: string; points: number; draftId?: string }[];
	asks: { title: string; points: number }[];
	coming: number;
	setAside: number;
} {
	const credits: { title: string; points: number }[] = [];
	const asks: { title: string; points: number }[] = [];
	for (const c of changes) {
		const input = c.input as { memberId?: string; title?: string; points?: number };
		if (input.memberId !== memberId || typeof input.points !== 'number') continue;
		const line = { title: input.title ?? '', points: input.points };
		if (c.actionId === 'chores.creditPoints') credits.push(line);
		else if (c.actionId === 'chores.requestReward') asks.push(line);
	}
	return {
		credits,
		asks,
		coming: credits.reduce((sum, c) => sum + c.points, 0),
		setAside: asks.reduce((sum, c) => sum + c.points, 0),
	};
}
