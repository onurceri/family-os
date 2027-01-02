<script lang="ts">
	import { Plus } from '@lucide/svelte';
	import { Button } from '@famos/ui/button';
	import { t } from '#lib/i18n.svelte.js';

	/**
	 * A new family's first day, above the first steps: the same landscape as the next-up
	 * card but not filled in, and one button that puts the first thing on it.
	 */
	let { action, href }: { action: string; href: string } = $props();
</script>

<section class="open" aria-labelledby="open-day-title" data-testid="open-day">
	<svg class="sun" viewBox="0 0 200 200" aria-hidden="true">
		<circle cx="100" cy="100" r="100" opacity="0.4" />
		<circle cx="100" cy="100" r="80" opacity="0.4" />
		<circle cx="100" cy="100" r="62" opacity="0.4" />
	</svg>
	<svg class="hills" viewBox="0 0 600 120" preserveAspectRatio="none" aria-hidden="true">
		<path opacity="0.45" d="M0 68C96 24 180 36 276 70S468 32 600 54V120H0z" />
		<path opacity="0.25" d="M0 98C120 70 252 76 360 98S528 80 600 90V120H0z" />
	</svg>
	<h2 id="open-day-title" class="font-serif">{t('home_open_title')}</h2>
	<p>{t('home_open_text')}</p>
	<Button {href}><Plus class="size-4" aria-hidden="true" />{action}</Button>
</section>

<style>
	.open {
		position: relative;
		isolation: isolate;
		overflow: hidden;
		display: grid;
		justify-items: start;
		align-content: start;
		gap: 12px;
		min-height: 16rem;
		margin-block-end: 24px;
		padding: 24px 28px 5rem 30px;
		border: 1px solid var(--line);
		border-radius: 22px;
		background: var(--surface);
	}
	svg {
		position: absolute;
		display: block;
		z-index: -1;
		fill: var(--accent);
		pointer-events: none;
	}
	.sun {
		width: 19rem;
		height: 19rem;
		inset-inline-end: -4rem;
		top: -3rem;
		opacity: 0.6;
	}
	.hills {
		width: 100%;
		height: 6rem;
		left: 0;
		bottom: 0;
	}
	h2 {
		font-size: var(--ramp-hero, 3.375rem);
		font-weight: 400;
		line-height: 1;
	}
	p {
		max-width: 22rem;
		color: var(--ink-soft);
	}
</style>
