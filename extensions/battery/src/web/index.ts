import { defineWebExtension } from '@famos/ui/slots';
import { BatteryMedium } from '@lucide/svelte';
import pkg from '../../package.json' with { type: 'json' };
import en from '../messages/en.json' with { type: 'json' };
import { SETTINGS_PATH } from './paths.js';
import { updateSettingsPresenter } from './presenters.js';

/**
 * The battery level of a wall tablet, in the top corner of its family display, and the settings
 * page saying where besides Today a screen shows it.
 */
export default defineWebExtension({
	manifest: pkg.famos,
	messages: en,
	drafts: [updateSettingsPresenter],
	labelKey: 'battery:feature_name',
	descriptionKey: 'battery:feature_description',
	nav: [
		{
			id: 'battery.settings',
			path: SETTINGS_PATH,
			labelKey: 'battery:nav',
			icon: BatteryMedium,
			placement: 'more',
			group: 'settings',
			section: 'family',
			// After Photos and weather.
			order: 36,
			requires: 'battery.manage',
		},
	],
	pages: [
		{
			id: 'battery.settings',
			requires: 'battery.manage',
			path: SETTINGS_PATH,
			component: () => import('./SettingsPage.svelte'),
		},
	],
	slots: [
		{
			slot: 'display.corner',
			id: 'battery.level',
			requires: 'battery.view',
			// The component draws there only when the family turned that on.
			asleep: true,
			component: () => import('./BatteryIndicator.svelte'),
		},
		{
			slot: 'settings.display',
			id: 'battery.link',
			order: 20,
			requires: 'battery.manage',
			component: () => import('./DevicesLink.svelte'),
		},
	],
});
