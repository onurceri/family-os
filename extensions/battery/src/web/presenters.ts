import { changePresenter } from '@famos/ui/slots';
import { BatteryMedium } from '@lucide/svelte';
import type { BatterySettings } from '../contract/index.js';

/** A change to where screens show their battery level, as an agent suggests it. */
export const updateSettingsPresenter = changePresenter<Partial<BatterySettings>>({
	actionId: 'battery.updateSettings',
	kindKey: 'battery:kind_displays',
	titleKey: 'battery:draft_title_update_settings',
	icon: BatteryMedium,
	fields: (input, c) =>
		(
			[
				['pages', 'battery:on_pages'],
				['slideshow', 'battery:on_slideshow'],
				['asleep', 'battery:on_asleep'],
			] as const
		).flatMap(([path, label]) =>
			input[path] === undefined
				? []
				: [{ path, label: c.t(label), value: c.t(input[path] ? 'battery:on' : 'battery:off') }],
		),
});
