import { describeRecurrence, formatTime } from '@famos/time';
import {
	changed,
	changePresenter,
	type DraftPresenter,
	draftDate,
	removalPresenter,
} from '@famos/ui/slots';
import { Gift, SquareCheckBig, Star, Users } from '@lucide/svelte';
import type { CreateChoreInput } from '../contract/index.js';

const nameOf = (members: readonly { id: string; displayName: string }[], id: string) =>
	members.find((m) => m.id === id)?.displayName ?? '';

/** A chore the AI or a person suggests. */
export const createChorePresenter: DraftPresenter<CreateChoreInput> = {
	actionId: 'chores.createChore',
	kind: (c) => c.t('chores:kind_chore'),
	icon: SquareCheckBig,
	title: (input) => input.title,
	fields: (input, c) => [
		{
			label: c.t('chores:draft_first_due'),
			value: draftDate(input.startDate, c),
			path: 'startDate',
		},
		...(input.recurrence
			? [
					{
						label: c.t('chores:draft_repeat'),
						value: describeRecurrence(
							{ interval: 1, ...input.recurrence } as Parameters<typeof describeRecurrence>[0],
							(key, options) => c.t(`chores:${key}`, options),
							c.dateLocale,
							c.weekStart,
							input.startDate,
						),
					},
				]
			: []),
		...(input.assigneeIds?.length
			? [
					{
						label: c.t('chores:draft_people'),
						value: input.assigneeIds.map((id) => nameOf(c.members, id)).join(' → '),
						path: 'assigneeIds',
					},
				]
			: []),
		...(input.rotation && input.assigneeIds && input.assigneeIds.length > 1
			? [
					{
						label: c.t('chores:draft_rotation'),
						value: c.t(`chores:rotation_${input.rotation}`),
						path: 'rotation',
					},
				]
			: []),
	],
	approveLabel: (c) => c.t('chores:draft_approve_chore'),
};

interface SetAssigneesDraft {
	id: string;
	memberIds: string[];
	choreTitle?: string | undefined;
	/** The chore's name on record, stored with the draft. */
	label?: string | undefined;
}

/** A proposed split: who takes turns on a chore, "who now → who then" while it waits. */
export const setAssigneesPresenter: DraftPresenter<SetAssigneesDraft> = {
	actionId: 'chores.setAssignees',
	kind: (c) => c.t('chores:kind_split'),
	icon: Users,
	title: (input, c) => input.label || input.choreTitle || c.t('chores:draft_a_chore'),
	fields: (input, c, before) => {
		const people = (ids: readonly string[]) =>
			ids.length ? ids.map((id) => nameOf(c.members, id)).join(', ') : c.t('chores:anyone');
		const was = Array.isArray(before?.memberIds) ? (before.memberIds as string[]) : undefined;
		return [
			{
				label: c.t('chores:draft_people'),
				...changed(was && people(was), people(input.memberIds)),
				path: 'memberIds',
			},
		];
	},
	approveLabel: (c) => c.t('chores:draft_approve_split'),
};

/** A proposal to mark a chore done. */
export const markDonePresenter: DraftPresenter<{
	id: string;
	dueDate: string;
	doneBy?: string;
	label?: string;
}> = {
	actionId: 'chores.markDone',
	kind: (c) => c.t('chores:kind_chore'),
	icon: SquareCheckBig,
	title: (input, c) => input.label || c.t('chores:draft_a_chore'),
	// The turn that is marked done, since a repeating chore has one every time.
	fields: (input, c) => [
		{ label: c.t('chores:draft_due'), value: draftDate(input.dueDate, c), path: 'dueDate' },
		...(input.doneBy
			? [
					{
						label: c.t('chores:draft_done_by'),
						value: nameOf(c.members, input.doneBy),
						path: 'doneBy',
					},
				]
			: []),
	],
	approveLabel: (c) => c.t('chores:draft_approve_done'),
};

/** A suggestion to archive a chore: its row's mark says it would be removed from the list. */
export const archiveChorePresenter = removalPresenter({
	actionId: 'chores.archiveChore',
	kindKey: 'chores:kind_chore',
	titleKey: 'chores:draft_title_archive_chore',
	icon: SquareCheckBig,
});

interface CreditDraft {
	completionId: string;
	memberId: string;
	points: number;
	title: string;
	doneAt?: number;
}

/** Points a chore earned, waiting for someone else to say yes. */
export const creditPointsPresenter: DraftPresenter<CreditDraft> = {
	actionId: 'chores.creditPoints',
	kind: (c) => c.t('chores:kind_points'),
	icon: Star,
	memberId: (input) => input.memberId,
	title: (input) => `${input.title} · +${input.points}`,
	fields: (input, c) => [
		{ label: c.t('chores:draft_for'), value: nameOf(c.members, input.memberId) },
		...(input.doneAt
			? [
					{
						label: c.t('chores:draft_done_at'),
						value: c.t('chores:draft_done_value', {
							time: formatTime(input.doneAt, c.timeZone, c.dateLocale, c.hourCycle),
						}),
					},
				]
			: []),
	],
	approveLabel: (c, input) =>
		input ? c.t('chores:give_points', { count: input.points }) : c.t('chores:draft_approve_points'),
	appliedLabel: (c) => c.t('chores:draft_points_given'),
};

interface RewardDraft {
	rewardId: string;
	memberId: string;
	points: number;
	title: string;
	balance?: number;
}

/** A reward someone asks for: the points come off when it is given. */
export const requestRewardPresenter: DraftPresenter<RewardDraft> = {
	actionId: 'chores.requestReward',
	kind: (c) => c.t('chores:kind_reward'),
	icon: Gift,
	memberId: (input) => input.memberId,
	title: (input) => `${input.title} · −${input.points}`,
	fields: (input, c) => [
		{ label: c.t('chores:draft_asked_by'), value: nameOf(c.members, input.memberId) },
		...(typeof input.balance === 'number'
			? [
					{
						label: c.t('chores:draft_has'),
						value: c.t('chores:draft_has_value', { count: input.balance }),
					},
				]
			: []),
	],
	approveLabel: (c) => c.t('chores:give_reward'),
	appliedLabel: (c) => c.t('chores:draft_reward_given'),
};

/** A change to a chore an agent suggests: its name, and the day its next turn moves to. */
export const updateChorePresenter = changePresenter<{
	chore?: { title?: string; startDate?: string };
	startDate?: string;
	onlyThisTurnOn?: string;
}>({
	actionId: 'chores.updateChore',
	kindKey: 'chores:kind_chore',
	titleKey: 'chores:draft_title_update_chore',
	icon: SquareCheckBig,
	name: (input) => input.chore?.title,
	fields: (input, c) => {
		const day = input.onlyThisTurnOn ?? input.chore?.startDate ?? input.startDate;
		return day
			? [{ label: c.t('chores:draft_due'), value: draftDate(day, c), path: 'chore.startDate' }]
			: [];
	},
});

/** New times for the evening count of open chores. */
export const setLeftTodayTimesPresenter = changePresenter<{ times?: string[] }>({
	actionId: 'chores.setLeftTodayTimes',
	kindKey: 'chores:kind_chore',
	titleKey: 'chores:draft_title_set_left_today_times',
	icon: SquareCheckBig,
	name: (input) => input.times?.join(', '),
});
