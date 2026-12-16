<script lang="ts">
	import { isApiError } from '@famos/api-client';
	import { untrack } from 'svelte';
	import { Sheet, SidePanel, wide } from '@famos/ui/famos';
	import type { AlarmMode, AlarmTries, Values } from '../contract/index.js';
	import AlarmKeypad from './AlarmKeypad.svelte';
	import { alarmSheetOf, firstMode, needsCode, operationOf, typeKey } from './alarm-sheet.js';
	import { loadAlarmTries, setAlarm } from './data.js';
	import { useHomeAssistant } from './i18n.js';
	import LevelTiles from './LevelTiles.svelte';
	import { sayValue } from './say.js';
	import { timeWords } from './words.js';

	/**
	 * An alarm's sheet: what it is now, then disarming, or arming in a mode the alarm offers, with
	 * its code each time: a keypad for a code of digits, a password field for any other. The button
	 * in the bar sends it; the sheet stays open until Home Assistant has answered, and says when it
	 * did not take the code, and when FamilyOS waits after too many wrong codes. The code lives only
	 * here, and only until it is sent. A half sheet below 1024 px, a side panel above.
	 */
	let {
		item,
		open,
		onclose,
	}: {
		item: Values['items'][number];
		open: boolean;
		onclose: () => void;
	} = $props();
	const { app, t } = useHomeAssistant();

	const sheet = $derived(alarmSheetOf(item.value));
	/** Changes only when another alarm is shown, not with each new reading. */
	const itemId = $derived(item.id);
	let mode = $state<AlarmMode | null>(null);
	let code = $state('');
	let sending = $state(false);
	let problem = $state<string | null>(null);
	let tries = $state<AlarmTries | null>(null);
	let timer: ReturnType<typeof setTimeout> | undefined;

	const chosen = $derived(mode ?? (sheet ? firstMode(sheet) : null));
	const operation = $derived(sheet ? operationOf(sheet, chosen) : null);
	const asksCode = $derived(sheet !== null && operation !== null && needsCode(sheet, operation));
	const waiting = $derived(tries?.waitUntil != null && tries.waitUntil > Date.now());
	const ready = $derived(operation !== null && !sending && !(asksCode && (code === '' || waiting)));

	const time = (at: number) =>
		timeWords(at, Date.now(), app.dateLocale(), app.hourCycle(), app.timeZone());
	const actionLabel = $derived(
		sending
			? t('switching')
			: operation
				? t(`alarm_do_${operation.slice('alarm_'.length)}` as 'alarm_do_disarm')
				: t('alarm_do_arm'),
	);

	function start() {
		mode = null;
		code = '';
		problem = null;
		sending = false;
		void readTries();
	}

	async function readTries() {
		try {
			tries = await loadAlarmTries(item.id);
		} catch {
			tries = null;
		}
	}

	function settle(message: string | null) {
		clearTimeout(timer);
		timer = undefined;
		sending = false;
		code = '';
		problem = message;
	}

	async function send() {
		if (!ready || !operation || !sheet) return;
		const typed = asksCode ? code : undefined;
		// Taken off the screen at once: only the request carries it from here.
		code = '';
		problem = null;
		sending = true;
		try {
			await setAlarm(item.id, { operation, ...(typed ? { code: typed } : {}) });
		} catch (error) {
			if (isApiError(error) && error.code === 'limit_reached') {
				await readTries();
				settle(null);
			} else settle(failedWords(operation));
			return;
		}
		// No answer at all: the card says what came of it, as for any switch.
		timer = setTimeout(() => {
			settle(null);
			onclose();
		}, 20_000);
	}

	const failedWords = (op: string) =>
		t(op === 'alarm_disarm' ? 'alarm_disarm_failed' : 'alarm_arm_failed', { name: item.label });

	// Once per opening of this alarm: a new reading of it (the card reads every few seconds) is
	// not a new start, and must not forget what is being sent.
	$effect(() => {
		if (!open) return;
		const id = itemId;
		untrack(start);
		const offFailed = app.onEvent('homeassistant.switch.failed', async (_name, payload) => {
			const said = payload as { id?: unknown; reason?: unknown } | null;
			if (said?.id !== id || !sending) return;
			if (said.reason === 'wrong_code' || said.reason === 'waiting') {
				await readTries();
				settle(said.reason === 'wrong_code' ? 'wrong_code' : null);
			} else settle(failedWords(operation ?? 'alarm_disarm'));
		});
		const offDone = app.onEvent('homeassistant.values.changed', (_name, payload) => {
			if ((payload as { id?: unknown } | null)?.id !== id || !sending) return;
			settle(null);
			onclose();
		});
		return () => {
			offFailed();
			offDone();
			clearTimeout(timer);
		};
	});

	// Digits typed on a keyboard go to the keypad, unless a field has the focus.
	$effect(() => {
		if (!open || sheet?.codeFormat !== 'number') return;
		const onkey = (event: KeyboardEvent) => {
			const target = event.target as HTMLElement | null;
			if (target?.closest('input, textarea')) return;
			if (event.key === 'Enter') return void send();
			const next = typeKey(code, event.key);
			if (next !== code) {
				code = next;
				problem = null;
				event.preventDefault();
			}
		};
		window.addEventListener('keydown', onkey);
		return () => window.removeEventListener('keydown', onkey);
	});

	function key(pressed: string) {
		code = typeKey(code, pressed);
		problem = null;
	}

	const modeWord = (m: AlarmMode) => t(`alarm_mode_${m}`);
</script>

{#snippet body()}
	{#if sheet}
		<div class="grid gap-5" data-testid="ha-alarm-sheet">
			<div
				class="rounded-[var(--r-ctl)] p-4 text-center {sheet.urgent
					? 'bg-attention text-on-color'
					: 'bg-idle text-ink'}"
				data-testid="ha-alarm-status"
				aria-live="polite"
			>
				<div class="text-[1.75rem] leading-tight font-bold">
					{sayValue(app, t, item.value).text}
				</div>
				{#if item.changedAt !== null}
					<div class="mt-1.5 text-[0.8125rem] {sheet.urgent ? '' : 'text-ink-soft'}">
						{t('alarm_since', { time: time(item.changedAt) })}
					</div>
				{/if}
			</div>
			{#if sheet.disarmed}
				{#if sheet.modes.length > 0}
					<div class="grid gap-2">
						<span class="text-[0.875rem] font-semibold">{t('alarm_arm_label')}</span>
						<LevelTiles
							count={sheet.modes.length}
							value={chosen === null ? 0 : sheet.modes.indexOf(chosen) + 1}
							label={t('alarm_arm_label')}
							labels={sheet.modes.map(modeWord)}
							columns={sheet.modes.length === 4 ? 2 : Math.min(sheet.modes.length, 3)}
							tileLabel={(level) => modeWord(sheet.modes[level - 1] ?? 'away')}
							disabled={sending}
							onpick={(level) => (mode = sheet.modes[level - 1] ?? null)}
						/>
					</div>
				{:else}
					<p class="text-ink-soft text-[0.8125rem]">{t('alarm_no_modes')}</p>
				{/if}
			{/if}
			{#if asksCode}
				<div class="grid gap-2">
					<label class="text-[0.875rem] font-semibold" for="ha-alarm-code"
						>{t(operation === 'alarm_disarm' ? 'alarm_code_disarm' : 'alarm_code_arm')}</label
					>
					{#if problem === 'wrong_code' && !waiting}
						<p class="text-attention text-[0.8125rem] font-semibold" role="alert">
							{t('alarm_wrong_code', { count: String(tries?.left ?? 0) })}
						</p>
					{:else if waiting && tries?.waitUntil}
						<p class="text-attention text-[0.8125rem] font-semibold" role="alert">
							{t('alarm_waiting', { time: time(tries.waitUntil) })}
						</p>
					{:else if problem}
						<p class="text-attention text-[0.8125rem] font-semibold" role="alert">{problem}</p>
					{/if}
					{#if sheet.codeFormat === 'number'}
						<AlarmKeypad length={code.length} disabled={sending || waiting} onkey={key} />
					{:else}
						<input
							id="ha-alarm-code"
							type="password"
							autocomplete="off"
							maxlength="64"
							class="bg-idle text-ink border-line focus-visible:ring-info h-12 w-full rounded-[var(--r-ctl)] border px-3.5 text-base focus-visible:ring-2 focus-visible:outline-none"
							disabled={sending || waiting}
							bind:value={code}
							oninput={() => (problem = null)}
							onkeydown={(event) => {
								if (event.key === 'Enter') void send();
							}}
						/>
					{/if}
					<p class="text-ink-soft text-[0.8125rem]">{t('alarm_code_note')}</p>
				</div>
			{:else}
				{#if problem}
					<p class="text-attention text-[0.8125rem] font-semibold" role="alert">{problem}</p>
				{/if}
				{#if sheet.disarmed && sheet.codeFormat !== null && sheet.modes.length > 0}
					<p class="text-ink-soft text-[0.8125rem]">{t('alarm_arms_without_code')}</p>
				{/if}
			{/if}
		</div>
	{/if}
{/snippet}

{#if wide.current}
	<SidePanel
		{open}
		title={item.label}
		closeLabel={t('close')}
		cancelLabel={t('cancel')}
		saveLabel={actionLabel}
		saveDisabled={!ready}
		onsave={send}
		{onclose}
	>
		{@render body()}
	</SidePanel>
{:else}
	<Sheet
		{open}
		half
		title={item.label}
		cancelLabel={t('cancel')}
		saveLabel={actionLabel}
		saveDisabled={!ready}
		onsave={send}
		{onclose}
	>
		{@render body()}
	</Sheet>
{/if}
