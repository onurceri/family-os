<script lang="ts">
	import { dateLocale, defaultHourCycle, formatTime } from '@famos/time';
	import { useNow } from '@famos/ui/now';
	import SleepCover from '#lib/SleepCover.svelte';
	import { clockShift, type LastClock } from '#lib/display/last-clock.js';
	import { browserFormatLocale } from '#lib/family.svelte.js';
	import { getLocale, setLocale, t } from '#lib/i18n.svelte.js';

	/**
	 * A display that starts while FamilyOS cannot be reached: a calm, large clock with the date, and
	 * at the foot, small, that it keeps trying. Written the family's way as the screen last heard it
	 * (`last`), else the browser's, and dark in the screen's dark hours as always.
	 */
	let { last }: { last: LastClock | null } = $props();

	// The language's pack is read from this browser's copy when the server is away.
	$effect(() => {
		if (last) void setLocale(last.locale);
	});

	const now = useNow(1000);
	const formatLocale = $derived(last?.formatLocale ?? browserFormatLocale());
	const hourCycle = $derived(last?.hourCycle ?? defaultHourCycle(formatLocale));
	const timeZone = $derived(last?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone);
	const locale = $derived(dateLocale(getLocale(), formatLocale, hourCycle));
	const time = $derived(formatTime(now.current, timeZone, locale, hourCycle));
	const date = $derived(
		new Intl.DateTimeFormat(locale, {
			weekday: 'long',
			day: 'numeric',
			month: 'long',
			timeZone,
		}).format(now.current),
	);
	const shift = $derived(clockShift(now.current));
</script>

<main
	class="bg-wall text-ink h-viewport relative grid place-items-center overflow-hidden"
	data-testid="unreachable-clock"
>
	<div
		class="grid justify-items-center gap-[2vh] text-center"
		style:transform="translate({shift.x}vw, {shift.y}vh)"
	>
		<!-- As large as its own length lets it be: "09:41" and "12:41 PM" both fill the width. -->
		<time
			class="type-figure whitespace-nowrap"
			style:font-size="min(42vh, {140 / time.length}vw)"
			style:line-height="1">{time}</time
		>
		<p class="text-ink-soft px-6 text-[max(1.25rem,min(5vh,4vw))]">{date}</p>
	</div>
	<p class="text-ink-soft absolute inset-x-0 bottom-[3vh] px-6 text-center text-sm" role="status">
		{t('display_unreachable')}
	</p>
	<SleepCover hours={last?.sleep ?? null} {timeZone} {locale} {hourCycle} />
</main>
