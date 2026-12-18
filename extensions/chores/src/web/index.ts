import { defineWebExtension } from '@famos/ui/slots';
import { Gift, SquareCheckBig } from '@lucide/svelte';
import pkg from '../../package.json' with { type: 'json' };
import { POINTS_SETTINGS_PATH } from '../contract/index.js';
import en from '../messages/en.json' with { type: 'json' };
import {
	archiveChorePresenter,
	createChorePresenter,
	creditPointsPresenter,
	markDonePresenter,
	requestRewardPresenter,
	setAssigneesPresenter,
	setLeftTodayTimesPresenter,
	updateChorePresenter,
} from './presenters.js';
import { choresBlock, choresToday } from './today.js';

/**
 * Chores UI: the Chores page (today, overdue, upcoming, one tap to tick off), today's chores per
 * person on Today (rings, bars, a block of its own) and Inbox presenters for suggested chores and
 * splits.
 */
export default defineWebExtension({
	manifest: pkg.famos,
	messages: en,
	labelKey: 'chores:feature_name',
	descriptionKey: 'chores:feature_description',
	offlineReads: ['/chores'],
	nav: [
		{
			id: 'chores.nav',
			path: '/chores',
			labelKey: 'chores:nav',
			icon: SquareCheckBig,
			placement: 'more',
			group: 'household',
			order: 5,
			requires: 'chores.view',
		},
		{
			// Off by default: until a family switches it on the page only holds the switch.
			id: 'chores.points',
			path: POINTS_SETTINGS_PATH,
			labelKey: 'chores:points_title',
			icon: Gift,
			placement: 'more',
			group: 'settings',
			section: 'family',
			// After Photos and weather.
			order: 36,
			requires: 'chores.rewards.manage',
		},
	],
	pages: [
		{
			id: 'chores.pointsSettings',
			requires: 'chores.rewards.manage',
			path: POINTS_SETTINGS_PATH,
			component: () => import('./PointsSettingsPage.svelte'),
		},
		{
			id: 'chores.page',
			requires: 'chores.view',
			path: '/chores',
			component: () => import('./ChoresPage.svelte'),
		},
		// A chore opened in the detail pane (a link opens the same chore).
		{
			id: 'chores.chore',
			requires: 'chores.view',
			path: '/chores/:id',
			component: () => import('./ChoresPage.svelte'),
		},
	],
	slots: [
		{
			slot: 'dashboard.card',
			id: 'chores.today',
			band: 'notes',
			order: 25,
			glance: true,
			block: choresBlock.id,
			requires: 'chores.use',
			component: () => import('./ChoresCard.svelte'),
		},
		{
			// Each person's points toward their goal, only where names may be shown.
			slot: 'display.widget',
			id: 'chores.points',
			labelKey: 'chores:points_section',
			order: 15,
			requires: 'chores.view',
			component: () => import('./DisplayPoints.svelte'),
		},
	],
	blocks: [choresBlock],
	today: [choresToday],
	drafts: [
		updateChorePresenter,
		setLeftTodayTimesPresenter,
		createChorePresenter,
		setAssigneesPresenter,
		markDonePresenter,
		archiveChorePresenter,
		creditPointsPresenter,
		requestRewardPresenter,
	],
});
