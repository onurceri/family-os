<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * Page title row (Ev Işığı): the title at the style's page size (type.css), an optional
	 * subtitle, actions on the right.
	 */
	let {
		title,
		subtitle,
		heading,
		actions,
		filter,
	}: {
		title: string;
		subtitle?: string;
		/** Takes the place of the title and subtitle; holds the page's `h1`, then a `.sub` line. */
		heading?: Snippet;
		actions?: Snippet;
		/** A choice that narrows the page (a Segmented): beside the actions, on phones a line of its
		 * own under the title. */
		filter?: Snippet;
	} = $props();
</script>

<header class="head mb-6 flex flex-wrap items-end gap-x-4 gap-y-2">
	<div class="titles grid min-w-0 gap-1.5">
		{#if heading}
			{@render heading()}
		{:else}
			<h1 class="type-page text-balance">{title}</h1>
			{#if subtitle}<p class="sub text-ink-soft max-w-prose">{subtitle}</p>{/if}
		{/if}
	</div>
	{#if filter}<div class="ml-auto filter">{@render filter()}</div>{/if}
	{#if actions}<div class="actions ml-auto flex items-center gap-2">{@render actions()}</div>{/if}
</header>

<style>
	.filter + .actions {
		margin-inline-start: 0;
	}
	/* Phones: the title sits on the dark frame and the page rises over it with round corners. */
	@media (width < 48rem) {
		.head {
			position: relative;
			margin: calc(-1 * var(--head-pull, var(--shell-top, 0px))) calc(-1 * var(--shell-x, 0px))
				0.25rem;
			padding: 1.25rem 1rem 2.75rem;
			background: var(--shell);
			color: var(--on-shell);
			--ink: var(--on-shell);
			--ink-soft: var(--shell-soft);
		}
		.head::after {
			content: '';
			position: absolute;
			/* One pixel over the edge: a fractional height would let the frame show as a hairline. */
			inset: auto 0 -1px;
			height: calc(1.375rem + 1px);
			background: var(--wall);
			border-radius: 1.375rem 1.375rem 0 0;
		}
		/* The title and the actions share a line; the subtitle takes the next one whole. */
		.titles {
			display: contents;
		}
		.titles > :global(:first-child) {
			flex: 1 1 auto;
			min-width: 0;
		}
		.titles :global(.sub) {
			order: 3;
			flex-basis: 100%;
			color: var(--shell-soft);
		}
		.actions {
			--ink: var(--on-shell);
			--ink-soft: var(--shell-soft);
			--idle: var(--shell-2);
			--surface: var(--shell-2);
			--line: var(--shell-2);
			--primary: var(--on-shell);
			--primary-foreground: var(--shell);
		}
		.filter {
			order: 4;
			flex-basis: 100%;
			margin-top: 0.5rem;
			/* The open option is a light piece on the dark track. */
			--idle: var(--shell-2);
			--surface: var(--on-shell);
			--ink: var(--shell);
			--ink-soft: var(--shell-soft);
		}
		.filter :global([role='radiogroup']),
		.filter :global(nav) {
			display: flex;
			width: 100%;
		}
		.filter :global([role='radio']),
		.filter :global(nav > a) {
			flex: 1 1 auto;
		}
	}
</style>
