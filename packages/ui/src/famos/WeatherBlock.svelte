<script lang="ts">
	import HourlyStrip, { type HourlyPoint } from './HourlyStrip.svelte';
	import { groundToken, type SkyPhase, WEATHER_VIEW_BOX, weatherArt } from './weather-art.js';
	import type { TodayFormat } from './today-v3.js';

	/**
	 * The weather on Today: an arched window with the weather outside (`weather-art.ts`), the
	 * temperature and one short sentence on its ground, then the hourly strip. Texts arrive
	 * translated (the sentence from ambient's `sayWeather`); the numbers are formatted here.
	 * Without a forecast the window is only the sky.
	 */
	let {
		temperature,
		format,
		summary,
		range,
		sentence,
		hours = [],
		strip = 'tiles',
		stripLabel,
		condition,
		source,
		variant = 'serif',
		sky,
		phase = 'day',
	}: {
		temperature?: number | undefined;
		format: TodayFormat;
		/** "Partly cloudy". */
		summary?: string;
		/** "H 19° · L 11° · 40 % rain". */
		range?: string;
		sentence?: string | null;
		hours?: readonly HourlyPoint[];
		strip?: 'tiles' | 'bars' | 'none';
		/** Accessible name of the hourly strip. */
		stripLabel: string;
		condition?: (code: number) => string;
		/** The attribution line ("Weather: Open-Meteo"). */
		source?: string;
		variant?: 'serif' | 'plain';
		/** The current WMO weather code; without one the window shows a clear sky. */
		sky?: { code: number } | undefined;
		/** The time of day the picture shows (`skyPhase`). */
		phase?: SkyPhase;
	} = $props();

	const degrees = $derived(
		temperature === undefined
			? null
			: `${new Intl.NumberFormat(format.formatLocale, { maximumFractionDigits: 0 }).format(Math.round(temperature) || 0)}°`,
	);
	const art = $derived(weatherArt(sky?.code ?? 0, phase));
	const words = $derived([sentence ?? summary, range].filter(Boolean));
</script>

<div class="weather {variant}" data-testid="weather-block">
	<div
		class="window"
		style:--under="var(--{groundToken(phase)})"
		style:background="var(--{groundToken(phase)})"
	>
		<svg viewBox={WEATHER_VIEW_BOX} preserveAspectRatio="xMidYMax meet" aria-hidden="true">
			<!-- The picture is built from this file's own shapes and theme tokens, never from data. -->
			<!-- eslint-disable-next-line svelte/no-at-html-tags -->
			{@html art}
		</svg>
		<div class="ground">
			{#if degrees !== null}
				<span class="temp font-display">{degrees}</span>
			{/if}
			<div class="say">
				{#if words[0]}<p class="lead">{words[0]}</p>{/if}
				{#if words[1]}<p class="range">{words[1]}</p>{/if}
			</div>
		</div>
	</div>
	{#if strip !== 'none' && hours.length > 0}
		<HourlyStrip {hours} {format} variant={strip} label={stripLabel} {condition} />
	{/if}
	{#if source}<span class="source">{source}</span>{/if}
</div>

<style>
	.weather {
		container: weather / inline-size;
		display: grid;
		gap: 10px;
		min-width: 0;
		color: var(--ink);
	}
	.window {
		position: relative;
		overflow: hidden;
		height: var(--weather-window, 296px);
		border-radius: 128px 128px 18px 18px;
		box-shadow: inset 0 0 0 2px var(--edge);
		color: var(--on-ground);
		container-type: size;
	}
	svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	/* The words stand on ground of their own: where they reach above the drawn ground (a long
	   sentence, a theme with a white sky) it fades in behind them. */
	.ground {
		position: absolute;
		inset: auto 0 0;
		display: flex;
		align-items: flex-end;
		gap: 12px;
		padding: 22px 18px 14px;
		background: linear-gradient(to bottom, transparent, var(--under) 22px);
	}
	.temp {
		font-size: var(--ramp-big, 4.625rem);
		font-weight: 600;
		line-height: 0.8;
		font-variant-numeric: tabular-nums;
	}
	.plain .temp {
		font-weight: 800;
		letter-spacing: -0.05em;
	}
	.say {
		display: grid;
		gap: 2px;
		min-width: 0;
		font-size: 0.875rem;
		line-height: 1.3;
		font-weight: 600;
	}
	.say p {
		margin: 0;
	}
	.lead {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		overflow: hidden;
	}
	.range {
		font-weight: 500;
		opacity: 0.9;
	}
	.source {
		font-size: 0.75rem;
		color: var(--ink-soft);
	}
	/* A narrow column: a smaller window and smaller figures. */
	@container (max-width: 11rem) {
		.temp {
			font-size: 2.75rem;
		}
		.say {
			font-size: 0.75rem;
		}
		.range {
			display: none;
		}
		/* Stacked, the figures reach higher, so the picture moves up and its ground goes on down
		   under them in the window's own ground colour. */
		svg {
			height: calc(100% - 3.5rem);
		}
		.ground {
			padding: 18px 12px 12px;
			background: linear-gradient(to bottom, transparent, var(--under) 18px);
			flex-direction: column;
			align-items: flex-start;
			gap: 6px;
		}
	}
	/* A low window in a narrow column (a wall display) has room for the sentence alone. */
	@container (max-height: 8rem) and (max-width: 20rem) {
		.range {
			display: none;
		}
	}
	/* Across a whole band the window is a lower, square-cornered view of the same landscape. */
	@container weather (min-width: 34rem) {
		.window {
			height: var(--weather-window, 224px);
			border-radius: 24px;
		}
	}
	@media (width < 48rem) {
		.window {
			height: var(--weather-window, 200px);
			border-radius: 90px 90px 14px 14px;
		}
	}
	.window :global(.drift) {
		animation: drift 24s ease-in-out infinite alternate;
	}
	.window :global(.fall) {
		animation: fall 1.6s linear infinite;
	}
	@keyframes drift {
		from {
			translate: -6px 0;
		}
		to {
			translate: 10px 0;
		}
	}
	@keyframes fall {
		from {
			translate: 0 -14px;
		}
		to {
			translate: -4px 14px;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.window :global(.drift),
		.window :global(.fall) {
			animation: none;
		}
	}
</style>
