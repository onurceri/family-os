import { defineCapability } from '@famos/sdk';
import { CHORES_REWARDS_APPROVE, CHORES_REWARDS_MANAGE } from '../contract/index.ts';

/**
 * What chores protect. `chores.view` is also the audience of its reminders.
 */
export const choresView = defineCapability({
	id: 'chores.view',
	label: 'chores:cap_view',
	level: 'view',
});
export const choresUse = defineCapability({
	id: 'chores.use',
	label: 'chores:cap_use',
	level: 'use',
});
export const choresEdit = defineCapability({
	id: 'chores.edit',
	label: 'chores:cap_edit',
	level: 'edit',
});
export const choresRewardsManage = defineCapability({
	id: CHORES_REWARDS_MANAGE,
	label: 'chores:cap_rewards_manage',
	level: 'manage',
});
export const choresRewardsApprove = defineCapability({
	id: CHORES_REWARDS_APPROVE,
	label: 'chores:cap_rewards_approve',
	level: 'edit',
	// Points are a promise to a child; by default only admins decide them. A role screen gives
	// it to anyone else who should.
	defaults: { admin: true, member: false, supervised: false, guest: false },
});
