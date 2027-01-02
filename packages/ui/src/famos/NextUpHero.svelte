<script lang="ts" module>
	import type { CountdownWords, NextUpMode } from './today-v3.js';

	/** The hero's words (catalog strings, already translated). */
	export interface NextUpWords {
		/** The caps label: "Next up". */
		nextUp: string;
		/** The toggle: its accessible name and its two segments. */
		toggle: string;
		family: string;
		me: string;
		countdown: CountdownWords;
	}
	export type { NextUpMode };
</script>

<script lang="ts">
	import type { TimelineItem } from '../slots.js';
	import Avatar from './Avatar.svelte';
	import Countdown from './Countdown.svelte';
	import HeroHouse from './HeroHouse.svelte';
	import HeroScene from './HeroScene.svelte';
	import Segmented from './Segmented.svelte';
	import { countdown, countdownName, formatClock, type TodayFormat } from './today-v3.js';

	/**
	 * The next thing, on the one accent surface of the page: a caps label
	 * `NEXT UP · <name>` with the person's avatar and the **Family | Me** toggle, the title on the
	 * card's whole width, then the time and place beside the countdown, the biggest
	 * number on the page (it never takes the title's room, so words stay whole). The
	 * toggle shows only for a person (`onmode`) and never in family mode (displays). Text is
	 * `on-accent`. The accessible name reads "Piano lesson, 15:45, in
	 * 25 minutes".
	 */
	let {
		item,
		now,
		format,
		words,
		member = null,
		mode = 'family',
		onmode,
		familyMode = false,
		variant = 'serif',
		countdownVariant = 'number',
		ringSize = 128,
	}: {
		item: TimelineItem;
		now: number;
		format: TodayFormat;
		words: NextUpWords;
		/** Whose it is (the item's first member); none for "anyone" or with names off. */
		member?: { displayName: string; color: string; photoUrl?: string | null } | null;
		mode?: NextUpMode;
		/** Saves the person's choice (`core.setMyNextUp`); without it there is no toggle. */
		onmode?: (mode: NextUpMode) => void;
		/** A display: no person, so no toggle and no link. */
		familyMode?: boolean;
		/** `serif`: the title in the serif slot (Broadsheet); `plain`: bold body face (Wall). */
		variant?: 'serif' | 'plain';
		countdownVariant?: 'number' | 'ring';
		ringSize?: number;
	} = $props();

	const start = $derived(item.start ?? now);
	const count = $derived(countdown(now, start, item.end));
	const name = $derived(countdownName(item, now, format, words.countdown));
	const range = $derived(
		item.end !== undefined && item.end - start >= 60_000
			? `${formatClock(start, format)}–${formatClock(item.end, format)}`
			: formatClock(start, format),
	);
	const meta = $derived([range, item.location?.trim()].filter(Boolean).join(' · '));
	const showToggle = $derived(!familyMode && onmode !== undefined);
	const options = $derived([
		{ value: 'family', label: words.family },
		{ value: 'me', label: words.me },
	]);
</script>

<section class="hero {variant}" aria-label={name} data-testid="next-up">
	<HeroScene />
	<div class="lab">
		{#if member}<Avatar
				name={member.displayName}
				color={member.color}
				photo={member.photoUrl}
				size={24}
			/>{/if}
		<span class="caps"
			>{words.nextUp}{#if member}{` · ${member.displayName}`}{/if}</span
		>
		{#if showToggle}
			<span class="toggle">
				<Segmented
					{options}
					value={mode}
					label={words.toggle}
					size="sm"
					onchange={(value) => onmode?.(value as NextUpMode)}
				/>
			</span>
		{/if}
	</div>
	<h2 class="title" class:font-serif={variant === 'serif'}>
		{#if !familyMode && item.href}<a href={item.href}>{item.title}</a>{:else}{item.title}{/if}
	</h2>
	<div class="meta">
		<span>{meta}</span>
		<HeroHouse />
	</div>
	<Countdown {count} {format} words={words.countdown} variant={countdownVariant} size={ringSize} />
</section>

<style>
	/*
	 * The title has the card's whole width; the countdown sits at the end of the time-and-place
	 * row. Wall's ring is a fixed size, so it stands beside the title and that row (its own area,
	 * never more than the ring's width).
	 */
	.hero {
		position: relative;
		isolation: isolate;
		overflow: hidden;
		min-height: var(--hero-height, 18rem);
		display: grid;
		grid-template-rows: auto 1fr auto;
		grid-template-columns: minmax(0, 1fr) auto;
		grid-template-areas:
			'lab lab'
			'title title'
			'meta count';
		column-gap: 16px;
		align-items: end;
		align-content: start;
		min-width: 0;
		padding: 24px 28px 26px 30px;
		border-radius: 22px;
		background: var(--accent);
		color: var(--on-accent);
		container-type: inline-size;
	}
	.plain {
		grid-template-areas:
			'lab lab'
			'title count'
			'meta count';
		border-radius: 24px;
	}
	.hero > :global(.countdown) {
		grid-area: count;
	}
	.plain > :global(.countdown) {
		align-self: center;
	}
	.lab {
		grid-area: lab;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}
	.lab :global(.day) {
		box-shadow: 0 0 0 2px var(--accent);
	}
	.caps {
		font-size: var(--ramp-label);
		font-weight: 800;
		letter-spacing: var(--ramp-label-tracking);
		text-transform: uppercase;
	}
	.toggle {
		margin-inline-start: auto;
	}
	/* A narrow hero: the toggle gets a line of its own, at the start, not floating mid-card. */
	@container (max-width: 36rem) {
		.toggle {
			flex-basis: 100%;
			margin-inline-start: 0;
		}
	}
	.title {
		grid-area: title;
		align-self: start;
		margin: 16px 0 10px;
		/* The style's size, smaller in a narrow card so that a long word still fits its line. */
		font-size: min(var(--ramp-hero, 3.375rem), 11cqi);
		line-height: 0.98;
		letter-spacing: -0.01em;
		/* Words stay whole: only a single word longer than the whole line breaks. */
		overflow-wrap: break-word;
		hyphens: manual;
	}
	.serif .title {
		font-weight: 400;
	}
	.plain .title {
		font-weight: 800;
		letter-spacing: -0.03em;
		line-height: 1;
	}
	.title a {
		color: inherit;
		text-decoration: none;
	}
	.title a:hover {
		text-decoration: underline;
	}
	.title a:focus-visible {
		outline: 2px solid var(--on-accent);
		outline-offset: 2px;
		border-radius: 4px;
	}
	/* The house stands at the end of the row, or above the words when they need the room: a row
	   that wraps upwards, so nothing is ever drawn over the time, the place or the countdown. */
	.meta {
		grid-area: meta;
		display: flex;
		flex-wrap: wrap-reverse;
		align-items: flex-start;
		gap: 8px 12px;
		min-width: 0;
		font-size: 0.9375rem;
		font-weight: 600;
	}
	.meta > span:first-child {
		min-width: 0;
		overflow-wrap: anywhere;
	}
</style>
