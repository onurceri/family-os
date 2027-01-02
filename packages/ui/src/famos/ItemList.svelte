<script lang="ts" generics="T extends { id: string; href: string; title: string; meta?: string }">
	import type { Snippet } from 'svelte';
	import { wide } from './wide.svelte.js';

	/**
	 * The items of a list-and-detail page: rows in the list pane from 1024 px (the chosen one
	 * tinted), and below that one card of rows with a chevron, which is the page. Each row has an
	 * icon or picture tile, a title and one line under it.
	 */
	let {
		items,
		selected = '',
		lead,
		action,
		label,
	}: {
		items: T[];
		selected?: string;
		/** The tile's content: an icon, or an `<img>` that fills it. */
		lead: Snippet<[T]>;
		/** One button at the row's end (beside the link, never inside it). */
		action?: Snippet<[T]>;
		/** Accessible name of the list (already translated). */
		label?: string;
	} = $props();

	const pane = $derived(wide.current);
</script>

<ul class={pane ? 'pane' : 'card'} aria-label={label}>
	{#each items as item (item.id)}
		{@const on = pane && item.id === selected}
		<li class:on class:acting={Boolean(action)}>
			<a href={item.href} aria-current={item.id === selected ? 'page' : undefined}>
				<span class="tile" aria-hidden="true">{@render lead(item)}</span>
				<span class="txt">
					<span class="title">{item.title}</span>
					{#if item.meta}<span class="meta">{item.meta}</span>{/if}
				</span>
				{#if !pane && !action}
					<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
				{/if}
			</a>
			{#if action}<span class="end">{@render action(item)}</span>{/if}
		</li>
	{/each}
</ul>

<style>
	ul {
		display: grid;
		min-width: 0;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: center;
		min-width: 0;
	}
	a {
		display: flex;
		flex: 1;
		align-items: center;
		gap: 13px;
		min-width: 0;
		color: var(--ink);
		text-decoration: none;
		outline: none;
		border-radius: inherit;
	}
	a:focus-visible {
		box-shadow: inset 0 0 0 2px var(--info);
	}
	.tile {
		display: grid;
		flex: none;
		place-items: center;
		width: 38px;
		height: 38px;
		overflow: hidden;
		border-radius: 11px;
		background: var(--tint);
		color: var(--primary);
	}
	.tile :global(svg) {
		width: 20px;
		height: 20px;
	}
	.tile :global(img) {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.txt {
		display: grid;
		flex: 1;
		min-width: 0;
	}
	/* Two lines, then cut: a long name stays readable in a narrow list. */
	.title,
	.meta {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
		overflow-wrap: anywhere;
	}
	.title {
		font-weight: 600;
		line-height: 1.35;
	}
	.meta {
		font-size: 0.875rem;
		color: var(--ink-soft);
		line-height: 1.4;
	}
	.end {
		flex: none;
		padding-inline-end: 8px;
	}

	/* In the pane: no lines, the chosen row tinted. */
	.pane {
		gap: 3px;
	}
	.pane li {
		border-radius: 12px;
	}
	.pane a {
		gap: 11px;
		min-height: 54px;
		padding: 8px 10px;
	}
	.pane .tile {
		width: 36px;
		height: 36px;
		border-radius: 10px;
		background: var(--idle);
		color: var(--ink-soft);
	}
	.pane li.on {
		background: var(--tint);
	}
	.pane li.on .tile {
		background: transparent;
		color: var(--primary);
	}
	@media (hover: hover) {
		.pane li:not(.on):hover {
			background: color-mix(in oklab, var(--idle) 55%, transparent);
		}
		.card li:hover {
			background: color-mix(in oklab, var(--idle) 55%, transparent);
		}
	}

	/* On a phone the list is the page: one card, rows with hairlines. */
	.card {
		overflow: hidden;
		background: var(--surface);
		border-radius: var(--r-card);
		box-shadow: inset 0 0 0 1px var(--line);
	}
	.card li {
		position: relative;
	}
	.card li + li::before {
		content: '';
		position: absolute;
		inset: 0 16px auto;
		height: 1px;
		background: var(--line);
	}
	.card a {
		min-height: 60px;
		padding: 9px 16px;
	}
	.chev {
		flex: none;
		width: 18px;
		height: 18px;
		fill: none;
		stroke: var(--ink-soft);
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.card .title,
	.card .meta {
		white-space: normal;
		overflow-wrap: anywhere;
	}
</style>
