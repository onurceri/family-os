<script lang="ts">
	import type { Snippet } from 'svelte';
	import { findApp } from '../app-context.js';
	import AwaitingMark from './AwaitingMark.svelte';

	/**
	 * The head of a record page: a 72 px icon tile (or photo), the name at the record size, one
	 * line of facts separated by dots with the members' avatars at the end, and `Edit` and a menu
	 * button at the right. With `recordId`, the line says "Waiting for approval" while a change the
	 * viewer made to it waits for someone else. Below 1024 px `back` leads to the list; on a phone
	 * the name and facts sit on the dark frame and the actions are the first row of the page.
	 */
	let {
		name,
		recordId,
		facts = [],
		icon,
		people,
		actions,
		back,
	}: {
		name: string;
		/** The record's id, to mark a change of the viewer's that waits for approval. */
		recordId?: string;
		/** Short facts such as the plate, the model, the fuel. Empty ones are left out. */
		facts?: (string | null | undefined)[];
		/** The tile's content (an icon) or a photo. */
		icon?: Snippet;
		/** Avatars of the people it belongs to. */
		people?: Snippet;
		/** Edit (outline) and the menu button (outline icon). */
		actions?: Snippet;
		/** The list this record is in: its address and its title. */
		back?: { href: string; label: string };
	} = $props();

	const shown = $derived(facts.filter((f): f is string => Boolean(f)));
	const app = findApp();
	const awaiting = $derived(recordId !== undefined && (app?.awaitsApproval(recordId) ?? false));
</script>

<header class="rhead">
	<div class="band">
		{#if back}
			<a class="back" href={back.href}
				><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg
				>{back.label}</a
			>
		{/if}
		{#if icon}<span class="disc" aria-hidden="true">{@render icon()}</span>{/if}
		<div class="txt">
			<h1 class="type-record">{name}</h1>
			{#if shown.length > 0 || people || awaiting}
				<p class="meta">
					{#if shown.length > 0}
						<span class="facts"
							><span class="fl"
								>{#each shown as fact, i (i)}<span class="fact">{fact}</span>{/each}</span
							></span
						>
					{/if}
					{#if people}<span class="pp">{@render people()}</span>{/if}
					{#if recordId}<AwaitingMark id={recordId} />{/if}
				</p>
			{/if}
		</div>
	</div>
	{#if actions}<div class="act">{@render actions()}</div>{/if}
</header>

<style>
	.rhead {
		container-type: inline-size;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 12px 18px;
		margin-bottom: 22px;
	}
	.band {
		display: flex;
		flex: 1 1 16rem;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px 18px;
		min-width: 0;
		min-height: 66px;
	}
	.back {
		display: none;
		flex-basis: 100%;
		align-items: center;
		gap: 4px;
		width: fit-content;
		min-height: 44px;
		font-weight: 600;
		font-size: 0.9375rem;
		color: var(--ink-soft);
		text-decoration: none;
	}
	.back:hover {
		color: var(--ink);
	}
	.back:focus-visible {
		outline: 2px solid var(--info);
		outline-offset: 2px;
		border-radius: 6px;
	}
	.back svg {
		width: 18px;
		height: 18px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	@media (width < 64rem) {
		.back {
			display: flex;
		}
	}
	.disc {
		display: grid;
		place-items: center;
		flex: none;
		width: 72px;
		height: 72px;
		overflow: hidden;
		border-radius: 18px;
		background: var(--tint);
		color: var(--primary);
	}
	.disc :global(svg) {
		width: 34px;
		height: 34px;
	}
	.disc :global(img) {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.txt {
		display: grid;
		gap: 4px;
		min-width: 0;
		flex: 1 1 10rem;
	}
	h1 {
		margin: 0;
		overflow-wrap: anywhere;
	}
	.meta {
		min-width: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 10px;
		margin: 0;
		font-size: 1rem;
		color: var(--ink-soft);
	}
	/* Each fact carries the dot before it, and the row of facts is shifted one dot to the start
	   and clipped there: a dot that would begin a wrapped line falls outside the clip, so no line
	   ever starts or ends with a lone separator. */
	.facts {
		display: block;
		min-width: 0;
		overflow: hidden;
	}
	.fl {
		display: flex;
		flex-wrap: wrap;
		row-gap: 4px;
		margin-inline-start: -1.25em;
	}
	/* A fact longer than the line ends in an ellipsis instead of running off the screen. */
	.fact {
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.fact::before {
		content: '\00b7' / '';
		display: inline-block;
		width: 1.25em;
		text-align: center;
		opacity: 0.5;
	}
	.pp {
		display: inline-flex;
		margin-inline-start: 2px;
	}
	.act {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		flex: 0 1 auto;
		min-width: 0;
		max-width: 100%;
	}
	/* Phones: the name and facts sit on the dark frame and the page rises over it (as the page
	   head does); the actions are the first thing on the page. */
	@media (width < 48rem) {
		.band {
			position: relative;
			flex-basis: 100%;
			margin: calc(-1 * var(--head-pull, var(--shell-top, 0px))) calc(-1 * var(--shell-x, 0px)) 0;
			padding: 0.5rem 1rem 2.25rem;
			background: var(--shell);
			color: var(--on-shell);
			--ink: var(--on-shell);
			--ink-soft: var(--shell-soft);
		}
		.band::after {
			content: '';
			position: absolute;
			inset: auto 0 -1px;
			height: calc(1.375rem + 1px);
			background: var(--wall);
			border-radius: 1.375rem 1.375rem 0 0;
		}
		.disc {
			display: none;
		}
	}
</style>
