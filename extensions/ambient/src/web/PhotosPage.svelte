<script lang="ts">
	import { formatTime } from '@famos/time';
	import { useNow } from '@famos/ui/now';
	import type { SlotProps } from '@famos/ui/slots';
	import { DEFAULT_TIMING, type PhotoList } from '../contract/index.js';
	import { loadPhotos } from './data.js';
	import { useAmbient } from './i18n.js';
	import Slideshow from './Slideshow.svelte';

	/**
	 * Family display page: the family's photos one after the other on the whole screen, like a photo
	 * frame, with the time at the top and the date at the bottom. On a screen that has pages this is
	 * how the photos come, since ambient mode does not take such a screen over. Without photos it
	 * is a calm clock. Nothing on it can be pressed; it reads the photos again each time it comes
	 * round and when they change.
	 */
	let { shown }: SlotProps['display.page'] = $props();
	const { app, t } = useAmbient();

	let photos = $state<PhotoList | null>(null);
	let loaded = $state(false);
	const clock = useNow(1000);
	const now = $derived(clock.current);

	async function load() {
		try {
			photos = await loadPhotos();
		} catch {
			// Keep what is there; the next reading tries again.
		}
		loaded = true;
	}

	$effect(() => {
		if (!shown) return;
		void load();
		const off = app.onEvent('ambient.', () => void load());
		return off;
	});

	const timing = $derived(photos?.timing ?? DEFAULT_TIMING);
	const date = $derived(
		new Intl.DateTimeFormat(app.dateLocale(), {
			weekday: 'long',
			day: 'numeric',
			month: 'long',
			timeZone: app.timeZone(),
		}).format(now),
	);
	const time = $derived(formatTime(now, app.timeZone(), app.dateLocale(), app.hourCycle()));
	/** A frame as soon as there are photos, so nothing jumps while the next one loads. */
	const framed = $derived((photos?.ids.length ?? 0) > 0);
</script>

<div
	class="relative size-full overflow-hidden {framed
		? 'day bg-backdrop text-on-color'
		: 'bg-wall text-ink'}"
	data-testid="photos-page"
>
	<Slideshow ids={photos?.ids ?? []} seconds={timing.slideSeconds} running={shown} />
	{#if framed}
		<time class="onphoto type-figure clock">{time}</time>
		<p class="onphoto date">{date}</p>
	{:else if loaded}
		<div class="relative grid size-full content-center justify-items-center gap-3 p-8 text-center">
			<time class="type-figure text-8xl">{time}</time>
			<p class="text-3xl font-bold first-letter:capitalize">{date}</p>
			<p class="text-ink-soft text-xl">{t('photos_page_none')}</p>
		</div>
	{/if}
</div>

<style>
	/* White with a black edge: it reads on any photo, light or dark, and covers none of it. The
	   edge is made of shadows, as older browsers draw a text stroke over the letter. */
	.onphoto {
		position: absolute;
		z-index: 10;
		max-width: calc(100% - 3rem);
		line-height: 1.1;
		--edge: max(1px, 0.035em);
		--back: calc(-1 * var(--edge));
		text-shadow:
			var(--edge) 0 var(--backdrop),
			var(--back) 0 var(--backdrop),
			0 var(--edge) var(--backdrop),
			0 var(--back) var(--backdrop),
			var(--edge) var(--edge) var(--backdrop),
			var(--edge) var(--back) var(--backdrop),
			var(--back) var(--edge) var(--backdrop),
			var(--back) var(--back) var(--backdrop),
			0 0 0.3em var(--scrim);
	}
	.clock {
		inset-block-start: calc(1.25rem + var(--display-corner, 0px));
		inset-inline-end: 1.5rem;
		font-size: clamp(3rem, 9vw, 8rem);
		white-space: nowrap;
	}
	/* Above the dots that say which page this is. */
	.date {
		inset-block-end: 2.5rem;
		inset-inline-start: 1.5rem;
		font-size: clamp(1.5rem, 3.5vw, 3rem);
		font-weight: 700;
	}
	.date::first-letter {
		text-transform: capitalize;
	}
</style>
