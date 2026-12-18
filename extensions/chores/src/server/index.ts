import { defineExtension } from '@famos/sdk';
import pkg from '../../package.json' with { type: 'json' };
import de from '../messages/de.json' with { type: 'json' };
import en from '../messages/en.json' with { type: 'json' };
import es from '../messages/es.json' with { type: 'json' };
import nl from '../messages/nl.json' with { type: 'json' };
import tr from '../messages/tr.json' with { type: 'json' };
import {
	choresEdit,
	choresRewardsApprove,
	choresRewardsManage,
	choresUse,
	choresView,
} from './capabilities.ts';
import {
	archiveChore,
	createChore,
	getChore,
	listAllChores,
	listChores,
	markDone,
	recentDone,
	setAssignees,
	undoDone,
	updateChore,
} from './chores.ts';
import { choresDigest } from './digest.ts';
import { leftTodayJob, leftTodayKind, scheduleLeftToday } from './left-today.ts';
import {
	archiveReward,
	createReward,
	creditedDone,
	creditPoints,
	getPoints,
	getPointsHistory,
	getPointsSettings,
	pointsChanged,
	pointsDecidedKind,
	pointsForAgents,
	proposePointsJob,
	requestReward,
	reversePoints,
	setCollectors,
	setGoal,
	setPoints,
	setRewardsOn,
	updateReward,
} from './points.ts';
import { choreDueKind, remindJob } from './reminders.ts';
import { getSettings, setLeftTodayTimes } from './settings.ts';
import { choresChanged } from './shared.ts';
import { migrations } from './store.ts';
import { getTodayByMember, todayByMemberAction } from './today.ts';
import { choreKind, doneKind, turnsKind } from './understand.ts';

/**
 * Chores: shared household work that rotates fairly and is ticked off with one tap. The AI may
 * suggest chores and a fair split as drafts and read whose turn it is; it never touches
 * completions.
 */
export default defineExtension({
	manifest: pkg.famos,
	messages: { en, tr, de, es, nl },
	migrations,
	ai: {
		kinds: [choreKind, doneKind, turnsKind],
		grants: [
			{
				id: 'chores.chores',
				label: 'chores:agent_thing_chores',
				what: 'chores:agent_thing_chores_what',
			},
			{
				id: 'chores.points',
				label: 'chores:agent_thing_points',
				what: 'chores:agent_thing_points_what',
				risk: 'high',
			},
			{
				id: 'chores.remove',
				label: 'chores:agent_thing_remove',
				what: 'chores:agent_thing_remove_what',
				risk: 'high',
				removes: true,
			},
		],
	},
	actions: [
		createChore,
		updateChore,
		archiveChore,
		setAssignees,
		markDone,
		undoDone,
		listChores,
		recentDone,
		choresDigest,
		todayByMemberAction,
		setLeftTodayTimes,
		setRewardsOn,
		setCollectors,
		createReward,
		updateReward,
		archiveReward,
		setPoints,
		setGoal,
		creditPoints,
		reversePoints,
		requestReward,
		pointsForAgents,
		creditedDone,
	],
	routes: [
		listAllChores,
		getChore,
		getTodayByMember,
		getSettings,
		getPoints,
		getPointsSettings,
		getPointsHistory,
	],
	events: [choresChanged, pointsChanged],
	capabilities: [choresView, choresUse, choresEdit, choresRewardsManage, choresRewardsApprove],
	notifications: [choreDueKind, leftTodayKind, pointsDecidedKind],
	jobs: [remindJob, leftTodayJob, proposePointsJob],
	async register(ctx) {
		await scheduleLeftToday(ctx);
	},
});
