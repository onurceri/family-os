<script lang="ts" module>
	import type { RepeatPreset } from './forms.js';

	export type { RepeatPreset };
	export interface RepeatLabels {
		none: string;
		daily: string;
		weekly: string;
		monthly: string;
		custom: string;
		until: string;
		/**
		 * "Every", before the interval field, for the count written in it (a language may say
		 * "Jeden" for one and "Alle" for more, or nothing before it); without it (or without
		 * `interval`) there is no field.
		 */
		every?: (freq: 'daily' | 'weekly' | 'monthly', count: number) => string;
		/** The unit after the interval field ("days"), for the count written in it. */
		unit?: (freq: 'daily' | 'weekly' | 'monthly', count: number) => string;
		/** The line under the weekly days naming the first time, given the date already written out. */
		firstTime?: (date: string) => string;
	}
</script>

<script lang="ts">
	import {
		firstRepeatDate,
		formatDate,
		MAX_INTERVAL,
		weekdayOf,
		weekdaysAfterDateChange,
	} from '@famos/time';
	import { untrack } from 'svelte';
	import { Input } from '../components/input/index.js';
	import { Label } from '../components/label/index.js';
	import { fieldAria } from './field-errors.js';
	import FieldError from './FieldError.svelte';

	/**
	 * Repeat presets (none / daily / weekly on chosen days / monthly) with an optional end date,
	 * shared by every form that schedules something. `custom` marks a rule outside the presets:
	 * it is shown but cannot be picked. Weekday codes are RRULE codes (`MO` … `SU`). `error` and
	 * `untilError` are reasons (translation keys) shown under the choice and the end date.
	 */
	let {
		preset = $bindable(),
		byDay = $bindable(),
		until = $bindable(),
		interval = $bindable(),
		days,
		labels,
		min,
		startDate,
		saved = false,
		dateLocale,
		idPrefix,
		error,
		untilError,
		intervalError,
	}: {
		preset: RepeatPreset;
		byDay: string[];
		until: string;
		/** Repeat every this many days, weeks or months; leave out for no interval field. */
		interval?: number;
		/** Weekdays in display order with localized short names. */
		days: readonly { code: string; label: string }[];
		labels: RepeatLabels;
		/** Earliest allowed end date (the start date). */
		min?: string;
		/**
		 * The date the series starts on. For a new item the weekly days follow it
		 * when it changes (see `weekdaysAfterDateChange`); a saved item keeps its days.
		 */
		startDate?: string | undefined;
		/**
		 * The item is already saved. Moving its date then never changes the days: a saved "every
		 * Tuesday" stays as it is.
		 */
		saved?: boolean;
		/** The reader's date locale, for the line that names the first time. */
		dateLocale?: string | undefined;
		idPrefix: string;
		error?: string | undefined;
		untilError?: string | undefined;
		/** The reason (a translation key) the interval is refused; `{{max}}` is the preset's longest. */
		intervalError?: string | undefined;
	} = $props();

	const presets = $derived([
		{ value: 'none', label: labels.none },
		{ value: 'daily', label: labels.daily },
		{ value: 'weekly', label: labels.weekly },
		{ value: 'monthly', label: labels.monthly },
	] as const);

	let seenDate = untrack(() => startDate ?? '');
	$effect(() => {
		const next = startDate ?? '';
		if (next === seenDate) return;
		const previous = seenDate;
		seenDate = next;
		untrack(() => {
			const moved = weekdaysAfterDateChange(byDay, previous, next, saved);
			if (moved.length === byDay.length && moved.every((d, i) => d === byDay[i])) return;
			byDay = days.map((d) => d.code).filter((c) => moved.includes(c));
		});
	});

	const first = $derived(
		preset === 'weekly' && labels.firstTime && dateLocale && startDate
			? firstRepeatDate(startDate, byDay)
			: null,
	);

	// Weekly starts on the weekday of the date; days already chosen stay.
	function pickPreset(next: RepeatPreset) {
		preset = next;
		if (next === 'weekly' && byDay.length === 0 && startDate) byDay = [weekdayOf(startDate)];
	}

	function toggleDay(code: string) {
		const next = byDay.includes(code) ? byDay.filter((d) => d !== code) : [...byDay, code];
		byDay = days.map((d) => d.code).filter((c) => next.includes(c));
	}

	const chip = (on: boolean) =>
		`min-h-11 rounded-full px-3.5 text-sm font-bold transition-colors ${on ? 'bg-tint text-primary ring-primary ring-2 ring-inset' : 'bg-idle text-ink-soft hover:text-ink'}`;
	const dayChip = (on: boolean) =>
		`min-h-11 min-w-11 rounded-full text-sm font-bold transition-colors ${on ? 'bg-tint text-primary ring-primary ring-2 ring-inset' : 'bg-idle text-ink-soft hover:text-ink'}`;
</script>

<div class="grid gap-2">
	<div
		id="{idPrefix}-repeat"
		class="flex flex-wrap gap-2"
		{...fieldAria(preset === 'weekly' ? undefined : error, `${idPrefix}-repeat`)}
	>
		{#each presets as p (p.value)}
			<button
				type="button"
				aria-pressed={preset === p.value}
				onclick={() => pickPreset(p.value)}
				class={chip(preset === p.value)}
			>
				{p.label}
			</button>
		{/each}
		{#if preset === 'custom'}
			<span class="{chip(true)} inline-flex items-center">{labels.custom}</span>
		{/if}
	</div>
	{#if preset === 'weekly'}
		<div
			id="{idPrefix}-days"
			class="flex flex-wrap gap-1"
			role="group"
			aria-label={labels.weekly}
			{...fieldAria(error, `${idPrefix}-days`)}
		>
			{#each days as day (day.code)}
				<button
					type="button"
					aria-pressed={byDay.includes(day.code)}
					onclick={() => toggleDay(day.code)}
					class={dayChip(byDay.includes(day.code))}
				>
					{day.label}
				</button>
			{/each}
		</div>
		<FieldError for="{idPrefix}-days" {error} />
		{#if first && labels.firstTime && dateLocale}
			<p class="text-ink-soft text-[0.8125rem]" data-testid="repeat-first-time">
				{labels.firstTime(formatDate(first, dateLocale))}
			</p>
		{/if}
	{:else}
		<FieldError for="{idPrefix}-repeat" {error} />
	{/if}
	{#if interval !== undefined && labels.every && (preset === 'daily' || preset === 'weekly' || preset === 'monthly')}
		{@const lead = labels.every(preset, interval ?? 1)}
		<div class="grid gap-1.5">
			<div class="flex items-center gap-2 text-sm">
				{#if lead}
					<Label for="{idPrefix}-interval" class="text-ink-soft font-normal">{lead}</Label>
				{/if}
				<Input
					id="{idPrefix}-interval"
					type="number"
					min={1}
					max={MAX_INTERVAL[preset]}
					bind:value={interval}
					class="w-20"
					data-testid="{idPrefix}-interval"
					aria-label={lead ? undefined : labels.unit?.(preset, interval ?? 1)}
					{...fieldAria(intervalError, `${idPrefix}-interval`)}
				/>
				<span class="text-ink-soft">{labels.unit?.(preset, interval ?? 1)}</span>
			</div>
			<FieldError
				for="{idPrefix}-interval"
				error={intervalError}
				params={{ max: MAX_INTERVAL[preset] }}
			/>
		</div>
	{/if}
	{#if preset !== 'none' && preset !== 'custom'}
		<div class="grid max-w-56 gap-1.5">
			<Label for="{idPrefix}-until">{labels.until}</Label>
			<Input
				id="{idPrefix}-until"
				type="date"
				bind:value={until}
				{min}
				{...fieldAria(untilError, `${idPrefix}-until`)}
			/>
			<FieldError for="{idPrefix}-until" error={untilError} />
		</div>
	{/if}
</div>
