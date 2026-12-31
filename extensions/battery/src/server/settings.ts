import { defineAction, defineRoute } from '@famos/sdk';
import { BatterySettingsSchema, UpdateSettingsInputSchema } from '../contract/index.ts';
import { batteryManage, batteryView, settingsChanged } from './capabilities.ts';
import { loadSettings, saveSettings } from './store.ts';

export const updateSettings = defineAction({
	id: 'battery.updateSettings',
	title: 'Choose where screens show their battery level',
	draftTitle: 'battery:draft_title_update_settings',
	input: UpdateSettingsInputSchema,
	output: BatterySettingsSchema.extend({ before: BatterySettingsSchema.optional() }),
	requires: batteryManage.id,
	approval: 'ai',
	undo: ({ before }) => (before ? { actionId: 'battery.updateSettings', input: before } : null),
	ai: {
		thing: 'battery.display',
		direct: true,
		agentsOnly: true,
		description:
			'Choose where the screens that show their battery level show it besides Today: on their other pages, over the photo slideshow, and while dark at night.',
	},
	async run(uow, input) {
		const before = await loadSettings(uow.db);
		await saveSettings(uow.db, input, uow.clock.now());
		uow.emit(settingsChanged, {});
		return { ...input, before };
	},
});

export const getSettings = defineRoute({
	method: 'get',
	path: '/settings',
	operationId: 'battery.getSettings',
	summary: 'Where screens show their battery level besides Today',
	requires: batteryView.id,
	response: BatterySettingsSchema,
	handle: (ctx) => loadSettings(ctx.db),
});
