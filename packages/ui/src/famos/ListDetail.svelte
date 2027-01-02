<script lang="ts">
	import { type Snippet, untrack } from 'svelte';
	import { openPath } from './open-path.js';
	import Page from './Page.svelte';
	import PageHeader from './PageHeader.svelte';
	import { wide } from './wide.svelte.js';

	/**
	 * The "list and detail" page pattern, in the `list-detail` template's frame (`Page`). From
	 * 1024 px the list is a 292 px pane on `surface` that runs the window's height, with its own
	 * title and add button, and the chosen item is beside it; the pane shows with one item too, so
	 * the page never changes shape. Below 1024 px only one side is shown: the list (with the page
	 * head), or the item once chosen. The selection lives in the URL, so the page passes `selected`.
	 *
	 * One rule for every page, so empty states look the same everywhere:
	 * - Nothing at all (`empty`): no pane, one centred empty state with the main action.
	 * - Something, nothing chosen, 1024 px and wider: with `first` (the address of the first item)
	 *   that item opens straight away, replacing this address so Back still leaves the page (after
	 *   leaving an item, only once the list's first item is a different one). There is never a
	 *   "choose on the left" hint.
	 * - A page without items to choose (no `first`, nothing `selected`) has no pane.
	 */
	let {
		title,
		subtitle,
		actions,
		paneActions,
		paneTop,
		selected,
		empty = false,
		emptyState,
		first,
		list,
		detail,
	}: {
		/** Omit when the list renders its own header. */
		title?: string;
		subtitle?: string;
		/** The main action in the page head, below 1024 px. */
		actions?: Snippet;
		/** The pane's own action (an add button) beside its title, from 1024 px. */
		paneActions?: Snippet;
		/** Under the pane's title: tabs, say. */
		paneTop?: Snippet;
		selected: boolean;
		empty?: boolean;
		/** What the page shows with nothing at all: an `EmptyState`. */
		emptyState?: Snippet;
		/** Where the first item opens; it opens by itself on wide windows when nothing is chosen. */
		first?: string;
		list: Snippet;
		detail: Snippet;
	} = $props();

	const paned = $derived(wide.current && !empty && (selected || first !== undefined));

	// Leaving an item (archived, removed, or closed with Back) must not open the first item again
	// at once: the list may still hold the item that was left until its reload arrives, so the
	// first item is opened by itself only once it is a different one than when the person left.
	let wasSelected = false;
	let stale = $state<string | undefined>();
	$effect(() => {
		if (selected) wasSelected = true;
		else if (wasSelected) {
			wasSelected = false;
			stale = untrack(() => first);
		}
	});
	$effect(() => {
		if (wide.current && !selected && !empty && first && first !== stale)
			openPath(first, { replace: true });
	});
</script>

{#snippet header()}
	{#if title}<PageHeader {title} {subtitle} {actions} />{/if}
{/snippet}

<Page template="list-detail">
	<!-- One tree for every layout: the list and the item keep their place when the layout changes
	     (the first item opening, a second item arriving), so neither is mounted, and loaded, twice. -->
	<div class={paned ? 'paned' : 'plain'}>
		{#if wide.current || !selected}
			<div class="pane">
				<div class="inner">
					{#if paned}
						{#if title}
							<div class="pane-head">
								<h2>{title}</h2>
								{#if paneActions}{@render paneActions()}{/if}
							</div>
							{#if subtitle}<p class="pane-sub">{subtitle}</p>{/if}
						{/if}
						{#if paneTop}<div class="pane-top">{@render paneTop()}</div>{/if}
					{:else}
						{@render header()}
					{/if}
					{@render list()}
				</div>
			</div>
		{/if}
		{#if selected}
			<div class="item">
				{@render detail()}
			</div>
		{/if}
	</div>
	{#if empty && !selected && emptyState}{@render emptyState()}{/if}
</Page>

<style>
	.plain,
	.plain > .pane,
	.plain > .pane > .inner,
	.plain > .item {
		display: contents;
	}
	.paned {
		display: grid;
		grid-template-columns: 18.25rem minmax(0, 1fr);
		margin: calc(-1 * var(--shell-top, 0px)) calc(-1 * var(--shell-x, 0px))
			calc(-1 * var(--shell-bottom, 0px));
		min-height: 100vh;
		min-height: 100dvh;
	}
	.pane-sub {
		margin-top: -10px;
		padding: 0 10px 14px;
		font-size: 0.875rem;
		color: var(--ink-soft);
		line-height: 1.4;
	}
	.pane {
		min-width: 0;
		background: var(--surface);
		border-inline-end: 1px solid var(--line);
	}
	/* The pane stays in view while the item scrolls, and scrolls by itself when it is taller. */
	.inner {
		position: sticky;
		top: 0;
		display: flex;
		flex-direction: column;
		gap: 3px;
		max-height: 100vh;
		overflow-y: auto;
		padding: 34px 14px 20px;
	}
	@supports (max-height: 100dvh) {
		.inner {
			max-height: 100dvh;
		}
	}
	.pane-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		min-height: 54px;
		padding: 0 10px 14px;
	}
	h2 {
		margin: 0;
		font-family: var(--font-title);
		font-size: 1.5rem;
		font-weight: 700;
		line-height: 1.1;
		overflow-wrap: anywhere;
		min-width: 0;
	}
	.pane-top {
		padding: 0 10px 10px;
	}
	.item {
		min-width: 0;
		padding: var(--shell-top, 0px) 24px var(--shell-bottom, 0px);
	}
	@media (min-width: 80rem) {
		.item {
			padding-inline: var(--shell-x, 40px);
		}
	}
</style>
