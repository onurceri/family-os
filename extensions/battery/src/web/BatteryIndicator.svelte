<script lang="ts">
	import { Zap } from '@lucide/svelte';
	import type { SlotProps } from '@famos/ui/slots';
	import type { BatterySettings } from '../contract/index.js';
	import { DEFAULT_SETTINGS } from '../contract/index.js';
	import { type BatterySource, type BatteryState, needsCharger, watchBattery } from './battery.js';
	import { loadSettings } from './data.js';
	import { useBattery } from './i18n.js';
	import { shownOn } from './shown.js';

	/**
	 * The battery of the screen's device: a battery filled to its level with the percentage in it, a
	 * bolt beside it while charging. Low and not charging, it turns solid in the attention color, to
	 * be seen from across the room. Over the dark screen it has no chip behind it. Nothing at all
	 * where the browser cannot say, so the display keeps no room for it there.
	 */
	const { app, t } = useBattery();
	let { screen, report }: SlotProps['display.corner'] = $props();

	let battery = $state<BatteryState | null>(null);
	$effect(() => watchBattery(navigator as BatterySource, (state) => (battery = state)));

	// Nothing is drawn before the family's choice is read, so nothing shows where it was turned off.
	let settings = $state<BatterySettings | null>(null);
	async function load() {
		try {
			settings = await loadSettings();
		} catch {
			// What was read last stays; a screen that never read them shows what a new family gets.
			settings ??= DEFAULT_SETTINGS;
		}
	}
	$effect(() => {
		void load();
		return app.onEvent('battery.', () => void load());
	});

	const drawn = $derived(battery !== null && settings !== null && shownOn(screen, settings));
	$effect(() => {
		const known = battery !== null && settings !== null;
		report?.({ today: known, page: known && shownOn('page', settings as BatterySettings) });
	});

	const low = $derived(battery !== null && needsCharger(battery));
	const level = $derived(
		battery
			? new Intl.NumberFormat(app.formatLocale(), { style: 'percent' }).format(
					battery.percent / 100,
				)
			: '',
	);
</script>

{#if battery && drawn}
	<div
		class="flex items-center gap-1 rounded-lg px-1.5 py-0.5 {screen === 'asleep'
			? ''
			: 'bg-wall'} {low ? 'text-attention' : 'text-ink'}"
		role="img"
		aria-label={t(battery.charging ? 'level_charging' : 'level', { level })}
		data-testid="display-battery"
		data-charging={battery.charging}
		data-low={low}
	>
		{#if battery.charging}
			<Zap class="size-4 fill-current" aria-hidden="true" />
		{/if}
		<span class="flex items-center gap-px" aria-hidden="true">
			<span
				class="relative grid h-6 min-w-13 place-items-center overflow-hidden rounded-md border-2 border-current px-1"
			>
				<span
					class="absolute inset-y-0 start-0 {low ? 'bg-attention' : 'bg-ink/20'}"
					style:width={low ? '100%' : `${battery.percent}%`}
				></span>
				<span class="relative text-sm leading-none font-bold tabular-nums {low ? 'text-wall' : ''}"
					>{level}</span
				>
			</span>
			<span class="h-2.5 w-[3px] rounded-e-sm bg-current"></span>
		</span>
	</div>
{/if}
