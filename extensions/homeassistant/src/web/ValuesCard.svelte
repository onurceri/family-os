<script lang="ts">
	import { TodayRow, TodaySection } from '@famos/ui/famos';
	import type { SlotProps } from '@famos/ui/slots';
	import { isAlarm, isClimate, type Values } from '../contract/index.js';
	import AlarmSheet from './AlarmSheet.svelte';
	import Controls from './Controls.svelte';
	import { detailsFor } from './controls.js';
	import { loadValues } from './data.js';
	import { useHomeAssistant } from './i18n.js';
	import { urgentFirst } from './alarm.js';
	import { sayValue, TONE_CLASS } from './say.js';
	import { createSwitcher } from './switching.svelte.js';
	import ThermostatSheet from './ThermostatSheet.svelte';
	import ThingSheet from './ThingSheet.svelte';

	/**
	 * Today, notes band: the sensors the family chose to show from Home Assistant, one row each,
	 * label and value. Values are read about every minute. When Home Assistant cannot be asked, or
	 * nothing is picked, the card says nothing: Today never shows an error for it. Someone who may
	 * switch things finds a switch or buttons on the rows the family allowed switching.
	 */
	let { size, report }: SlotProps['dashboard.card'] = $props();
	const { app, t } = useHomeAssistant();
	const allowed = $derived(app.can('homeassistant.view'));
	const maySwitch = $derived(app.access('homeassistant.switch') !== 'no');
	const maySetClimate = $derived(app.access('homeassistant.setClimate') !== 'no');
	const mayArm = $derived(app.access('homeassistant.setAlarm') !== 'no');
	/** Whether this reader may change this row: a thermostat, an alarm and the rest each have their own permission. */
	const mayChange = (item: Values['items'][number]) =>
		item.control &&
		(isClimate(item.entityId) ? maySetClimate : isAlarm(item.entityId) ? mayArm : maySwitch);
	/** A thermostat and an alarm open a sheet from the whole row. */
	const opensSheet = (item: Values['items'][number]) =>
		(isClimate(item.entityId) || isAlarm(item.entityId)) && mayChange(item);

	let values = $state<Values | null>(null);
	let loaded = $state(false);
	async function load(): Promise<Values | null> {
		try {
			values = await loadValues();
		} catch {
			values = null;
		} finally {
			loaded = true;
		}
		return values;
	}
	const shown = $derived(values?.status === 'ok' ? urgentFirst(values.items) : []);
	/** The row whose sheet is open, read live so the sheet follows the value. */
	let openId = $state<string | null>(null);
	const opened = $derived(shown.find((item) => item.id === openId) ?? null);
	const switcher = createSwitcher({
		app,
		t,
		reload: load,
		shown: () => shown,
		quiet: (id) => openId === id && opened !== null && isAlarm(opened.entityId),
	});

	// Reports only once loaded: the page keeps the last report while a card moves between columns.
	$effect(() => {
		if (!allowed) report({ count: 0, quietKey: 'homeassistant:quiet_values' });
		else if (loaded) report({ count: shown.length, quietKey: 'homeassistant:quiet_values' });
	});

	$effect(() => {
		if (!allowed) return;
		void load();
		const refresh = setInterval(() => void load(), 60_000);
		const off = app.onEvent('homeassistant.', () => void load());
		return () => {
			clearInterval(refresh);
			off();
		};
	});
	$effect(() => () => switcher.stop());
</script>

{#if allowed && size !== 'line' && shown.length > 0}
	<TodaySection title={t('card_title')} count={String(shown.length)}>
		<div class="grid gap-2" data-testid="homeassistant-card">
			{#each shown as item (item.id)}
				{@const said = sayValue(app, t, item.value)}
				{@const busy = switcher.busy(item.id)}
				{@const more =
					maySwitch && item.control && detailsFor(item.entityId, item.value).length > 0}
				{@const controlled =
					maySwitch && item.control && !isClimate(item.entityId) && !isAlarm(item.entityId)}
				{#if opensSheet(item)}
					<!-- A thermostat or an alarm reads like the rows beside it; the whole row opens its sheet. -->
					<button
						type="button"
						class="focus-visible:ring-info block w-full cursor-pointer rounded-[var(--r-item)] text-start focus-visible:ring-2 focus-visible:outline-none"
						data-testid={isAlarm(item.entityId)
							? 'homeassistant-alarm-row'
							: 'homeassistant-thermostat-row'}
						onclick={() => (openId = item.id)}
					>
						<TodayRow title={item.label}>
							{#snippet trailing()}
								<span class="flex items-center gap-2">
									<span
										class="text-[0.9375rem] font-semibold {busy
											? 'text-ink-soft'
											: TONE_CLASS[said.tone]}"
										aria-live="polite">{busy ? t('switching') : said.text}</span
									>
									<svg
										class="text-ink-soft size-4 shrink-0 rtl:-scale-x-100"
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										stroke-linecap="round"
										stroke-linejoin="round"
										aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg
									>
								</span>
							{/snippet}
						</TodayRow>
					</button>
				{:else if controlled}
					<!-- A control is the last item of its row, and the state goes under the name. -->
					<TodayRow
						title={item.label}
						meta={busy ? t('switching') : said.text}
						metaTone={busy ? 'soft' : said.tone}
						tall
						onopen={more ? () => (openId = item.id) : undefined}
					>
						{#snippet trailing()}
							<Controls {item} {busy} onswitch={(request) => void switcher.run(item, request)} />
						{/snippet}
					</TodayRow>
				{:else}
					<TodayRow title={item.label}>
						{#snippet trailing()}
							<span
								class="text-[0.9375rem] font-semibold {TONE_CLASS[said.tone]}"
								aria-live="polite">{said.text}</span
							>
						{/snippet}
					</TodayRow>
				{/if}
			{/each}
			{#if shown.some((item) => item.control && !mayChange(item))}
				<p class="text-ink-soft px-1 text-[0.8125rem]" data-testid="homeassistant-switch-hint">
					{t('switch_hint')}
				</p>
			{/if}
		</div>
	</TodaySection>
{/if}

{#if opened && isAlarm(opened.entityId)}
	<AlarmSheet item={opened} open onclose={() => (openId = null)} />
{:else if opened && isClimate(opened.entityId)}
	<ThermostatSheet
		item={opened}
		open
		busy={switcher.busy(opened.id)}
		onclose={() => (openId = null)}
		onswitch={(requests) => void switcher.run(opened, requests)}
	/>
{:else if opened}
	<ThingSheet
		item={opened}
		open
		busy={switcher.busy(opened.id)}
		onclose={() => (openId = null)}
		onswitch={(requests) => void switcher.run(opened, requests)}
	/>
{/if}
