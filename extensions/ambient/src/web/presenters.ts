import { changePresenter } from '@famos/ui/slots';
import { Images } from '@lucide/svelte';

/** A change to the weather on the family displays, as an agent suggests it. */
export const updateWeatherPresenter = changePresenter<{ place?: { name?: string } | null }>({
	actionId: 'ambient.updateWeather',
	kindKey: 'ambient:kind_displays',
	titleKey: 'ambient:draft_title_update_weather',
	icon: Images,
	name: (input) => input.place?.name,
});

/** When the family displays switch to photos, and for how long each stays. */
export const updateTimingPresenter = changePresenter<{
	idleMinutes?: number;
	slideSeconds?: number;
}>({
	actionId: 'ambient.updateTiming',
	kindKey: 'ambient:kind_displays',
	titleKey: 'ambient:draft_title_update_timing',
	icon: Images,
	fields: (input, c) => [
		...(input.idleMinutes !== undefined
			? [
					{
						label: c.t('ambient:draft_idle_minutes'),
						value: String(input.idleMinutes),
						path: 'idleMinutes',
					},
				]
			: []),
		...(input.slideSeconds !== undefined
			? [
					{
						label: c.t('ambient:draft_slide_seconds'),
						value: String(input.slideSeconds),
						path: 'slideSeconds',
					},
				]
			: []),
	],
});
