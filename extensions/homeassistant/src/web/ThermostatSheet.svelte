<script lang="ts">
	import { Sheet, SidePanel, wide } from '@famos/ui/famos';
	import { Minus, Plus } from '@lucide/svelte';
	import type { Values } from '../contract/index.js';
	import type { SwitchRequest } from './controls.js';
	import { useHomeAssistant } from './i18n.js';
	import LevelTiles from './LevelTiles.svelte';
	import { SEND_AFTER_MS, stepTarget, thermostatOf } from './thermostat.js';
	import { climateActionWord, numberWords, optionWords } from './words.js';

	/**
	 * A thermostat's sheet: its mode as tiles, its target with − and + (one step a tap, sent a
	 * moment after the last tap, never past its own limits or the family's range), and its preset.
	 * In a mode that keeps a range the range is shown, not set. With "Ask before switching" every
	 * change is staged and Set sends them. A half sheet below 1024 px, a side panel above.
	 */
	let {
		item,
		open,
		busy = false,
		onclose,
		onswitch,
	}: {
		item: Values['items'][number];
		open: boolean;
		busy?: boolean;
		onclose: () => void;
		onswitch: (requests: SwitchRequest[]) => void;
	} = $props();
	const { app, t } = useHomeAssistant();

	const thermostat = $derived(thermostatOf(item.value, item.range));
	const asking = $derived(item.confirm);

	/** What was changed and not yet sent (a run of taps, or anything staged when asking first). */
	let mode = $state<string | null>(null);
	let target = $state<number | null>(null);
	let preset = $state<string | null>(null);
	let timer: ReturnType<typeof setTimeout> | undefined;

	$effect(() => {
		if (!open) {
			clearTimeout(timer);
			mode = null;
			target = null;
			preset = null;
		}
	});
	// A target that has shown up in the reading is no longer waiting.
	$effect(() => {
		if (!asking && target !== null && thermostat?.target?.value === target) target = null;
	});
	$effect(() => () => clearTimeout(timer));

	const shownMode = $derived(mode ?? thermostat?.mode ?? null);
	const shownPreset = $derived(preset ?? thermostat?.preset ?? null);
	const shownTarget = $derived(target ?? thermostat?.target?.value ?? null);

	const degrees = (n: number) => `${numberWords(n, app.formatLocale())}°`;
	const word = (option: string) => optionWords(option, (key) => t(key));

	function sendTarget() {
		clearTimeout(timer);
		timer = undefined;
		if (target !== null) onswitch([{ operation: 'set_temperature', value: target }]);
	}
	function tap(direction: 1 | -1) {
		const at = thermostat?.target;
		if (!at || busy || shownTarget === null) return;
		target = stepTarget(at, shownTarget, direction);
		if (asking) return;
		clearTimeout(timer);
		timer = setTimeout(sendTarget, SEND_AFTER_MS);
	}
	function pickMode(picked: string) {
		if (busy) return;
		if (asking) mode = picked;
		else onswitch([{ operation: 'set_hvac_mode', value: picked }]);
	}
	function pickPreset(picked: string) {
		if (busy) return;
		if (asking) preset = picked;
		else onswitch([{ operation: 'set_preset_mode', value: picked }]);
	}
	function close() {
		// A run of taps still waiting is sent, not lost.
		if (!asking && timer !== undefined) sendTarget();
		onclose();
	}
	function set() {
		const requests: SwitchRequest[] = [];
		if (mode !== null && mode !== thermostat?.mode)
			requests.push({ operation: 'set_hvac_mode', value: mode });
		if (target !== null && target !== thermostat?.target?.value)
			requests.push({ operation: 'set_temperature', value: target });
		if (preset !== null && preset !== thermostat?.preset)
			requests.push({ operation: 'set_preset_mode', value: preset });
		if (requests.length > 0) onswitch(requests);
		onclose();
	}

	const now = $derived.by(() => {
		if (!thermostat || thermostat.current === null) return null;
		const doing = climateActionWord(thermostat.action);
		const temp = degrees(thermostat.current);
		return doing
			? t('thermostat_now_doing', { temp, doing: t(doing) })
			: t('thermostat_now', { temp });
	});
	const atLow = $derived(
		!thermostat?.target || shownTarget === null || shownTarget <= thermostat.target.low,
	);
	const atHigh = $derived(
		!thermostat?.target || shownTarget === null || shownTarget >= thermostat.target.high,
	);
	const ROUND =
		'bg-surface text-ink shadow-lit focus-visible:ring-info grid size-14 shrink-0 cursor-pointer place-items-center rounded-full focus-visible:ring-2 focus-visible:outline-none disabled:cursor-default disabled:opacity-40 [&>svg]:size-6';
</script>

{#snippet body()}
	{#if thermostat}
		<div class="grid gap-5" data-testid="ha-thermostat-sheet">
			{#if thermostat.modes.length > 0}
				<div class="grid gap-2">
					<span class="text-[0.875rem] font-semibold">{t('mode_label')}</span>
					<LevelTiles
						count={thermostat.modes.length}
						value={shownMode === null ? 0 : thermostat.modes.indexOf(shownMode) + 1}
						label={t('mode_label')}
						labels={thermostat.modes.map(word)}
						columns={Math.min(thermostat.modes.length, 3)}
						tileLabel={(level) => word(thermostat.modes[level - 1] ?? '')}
						disabled={busy}
						onpick={(level) => pickMode(thermostat.modes[level - 1] ?? '')}
					/>
				</div>
			{/if}
			<div class="grid gap-2">
				<span class="text-[0.875rem] font-semibold">{t('target_label')}</span>
				{#if thermostat.target && shownTarget !== null}
					<div
						class="bg-idle flex items-center justify-between gap-4 rounded-[var(--r-ctl)] p-3"
						data-testid="ha-thermostat-target"
					>
						<button
							type="button"
							class={ROUND}
							aria-label={t('decrease')}
							disabled={busy || atLow}
							onclick={() => tap(-1)}><Minus /></button
						>
						<div class="min-w-0 text-center" aria-live="polite">
							<div class="type-figure text-ink leading-none">
								{degrees(shownTarget)}
							</div>
							{#if busy || now}
								<div class="text-ink-soft mt-1.5 text-[0.8125rem]">
									{busy ? t('switching') : now}
								</div>
							{/if}
						</div>
						<button
							type="button"
							class={ROUND}
							aria-label={t('increase')}
							disabled={busy || atHigh}
							onclick={() => tap(1)}><Plus /></button
						>
					</div>
					<p class="text-ink-soft text-[0.8125rem]">
						{#if thermostat.allowed}
							{t('thermostat_allowed', {
								low: degrees(thermostat.allowed.low),
								high: degrees(thermostat.allowed.high),
							})}
						{:else}
							{t('thermostat_step', { step: degrees(thermostat.target.step) })}
						{/if}
					</p>
				{:else if thermostat.range}
					<div
						class="bg-idle grid gap-1.5 rounded-[var(--r-ctl)] p-3 text-center"
						data-testid="ha-thermostat-range"
					>
						<div class="type-figure text-ink leading-none">
							{t('value_climate_range', {
								low: numberWords(thermostat.range.low, app.formatLocale()),
								high: degrees(thermostat.range.high),
							})}
						</div>
						{#if now}<div class="text-ink-soft text-[0.8125rem]">{now}</div>{/if}
					</div>
					<p class="text-ink-soft text-[0.8125rem]">{t('thermostat_range_note')}</p>
				{:else}
					<p class="text-ink-soft text-[0.8125rem]">
						{thermostat.current === null
							? t('thermostat_off')
							: t('thermostat_off_room', { temp: degrees(thermostat.current) })}
					</p>
				{/if}
			</div>
			{#if thermostat.presets.length > 0}
				<div class="grid gap-2">
					<span class="text-[0.875rem] font-semibold">{t('preset_label')}</span>
					<LevelTiles
						count={thermostat.presets.length}
						value={shownPreset === null ? 0 : thermostat.presets.indexOf(shownPreset) + 1}
						label={t('preset_label')}
						labels={thermostat.presets.map(word)}
						columns={thermostat.presets.length === 4 ? 2 : Math.min(thermostat.presets.length, 3)}
						tileLabel={(level) => word(thermostat.presets[level - 1] ?? '')}
						disabled={busy}
						onpick={(level) => pickPreset(thermostat.presets[level - 1] ?? '')}
					/>
				</div>
			{/if}
			{#if asking}
				<p class="text-ink-soft text-[0.8125rem]">{t('ask_note')}</p>
			{/if}
		</div>
	{/if}
{/snippet}

{#if wide.current}
	<SidePanel
		{open}
		title={item.label}
		closeLabel={t('close')}
		cancelLabel={asking ? t('cancel') : undefined}
		saveLabel={asking ? t('set') : undefined}
		onsave={asking ? set : undefined}
		onclose={close}
	>
		{@render body()}
	</SidePanel>
{:else}
	<Sheet
		{open}
		half
		title={item.label}
		cancelLabel={asking ? t('cancel') : undefined}
		saveLabel={asking ? t('set') : t('sheet_done')}
		onsave={asking ? set : close}
		onclose={close}
	>
		{@render body()}
	</Sheet>
{/if}
