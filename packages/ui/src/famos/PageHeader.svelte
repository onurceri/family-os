<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * Page title row (Ev Işığı): the title at the style's page size (type.css), an optional
	 * subtitle, actions on the right.
	 */
	let { title, subtitle, actions }: { title: string; subtitle?: string; actions?: Snippet } =
		$props();
</script>

<header class="head mb-6 flex flex-wrap items-end gap-x-4 gap-y-2">
	<div class="grid min-w-0 gap-1.5">
		<h1 class="type-page text-balance">{title}</h1>
		{#if subtitle}<p class="sub text-ink-soft max-w-prose">{subtitle}</p>{/if}
	</div>
	{#if actions}<div class="actions ml-auto flex items-center gap-2">{@render actions()}</div>{/if}
</header>

<style>
	/* Phones: the title sits on the dark frame and the page rises over it with round corners. */
	@media (width < 48rem) {
		.head {
			position: relative;
			margin: calc(-1 * var(--head-pull, var(--shell-top, 0px))) calc(-1 * var(--shell-x, 0px))
				0.25rem;
			padding: 1.25rem 1rem 2.75rem;
			background: var(--shell);
			color: var(--on-shell);
		}
		.head::after {
			content: "";
			position: absolute;
			inset: auto 0 0;
			height: 1.375rem;
			background: var(--wall);
			border-radius: 1.375rem 1.375rem 0 0;
		}
		.sub {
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
	}
</style>
