<script lang="ts">
	import { Delete } from '@lucide/svelte';
	import { useHomeAssistant } from './i18n.js';

	/**
	 * A ten-key pad for an alarm's code: a dot per digit typed (never the digits), 1 to 9, 0 and a
	 * key that takes the last digit back. The keyboard types on it too (`typeKey` in the sheet).
	 */
	let {
		length,
		disabled = false,
		onkey,
	}: {
		/** How many digits are typed. */
		length: number;
		disabled?: boolean;
		onkey: (key: string) => void;
	} = $props();
	const { t } = useHomeAssistant();
	const KEY =
		'bg-surface text-ink shadow-lit focus-visible:ring-info h-14 cursor-pointer rounded-[var(--r-ctl)] text-[1.5rem] font-semibold tabular-nums focus-visible:ring-2 focus-visible:outline-none disabled:cursor-default disabled:opacity-40';
</script>

<div class="grid gap-3" data-testid="ha-alarm-keypad">
	<div
		class="flex h-[22px] items-center justify-center gap-3.5"
		role="status"
		aria-label={t('alarm_code_typed', { count: String(length) })}
	>
		{#each Array.from({ length }, (_, i) => i) as i (i)}
			<span class="bg-ink size-3.5 rounded-full"></span>
		{/each}
	</div>
	<div class="grid grid-cols-3 gap-2">
		{#each ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as key (key)}
			<button type="button" class={KEY} {disabled} onclick={() => onkey(key)}>{key}</button>
		{/each}
		<span></span>
		<button type="button" class={KEY} {disabled} onclick={() => onkey('0')}>0</button>
		<button
			type="button"
			class="text-ink-soft focus-visible:ring-info grid h-14 cursor-pointer place-items-center rounded-[var(--r-ctl)] focus-visible:ring-2 focus-visible:outline-none disabled:cursor-default disabled:opacity-40 [&>svg]:size-7"
			aria-label={t('alarm_key_delete')}
			disabled={disabled || length === 0}
			onclick={() => onkey('Backspace')}><Delete /></button
		>
	</div>
</div>
