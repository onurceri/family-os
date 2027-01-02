<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * What a section of a page holds when it holds nothing yet (papers, costs, a service log): one
	 * quiet 48 px row with an 18 px icon, one sentence, and an optional link or button at the end.
	 * Whole pages with nothing use `EmptyState` instead.
	 */
	let {
		text,
		icon,
		children,
		testid,
	}: {
		text: string;
		/** The section's icon, drawn at 18 px. */
		icon: Snippet;
		/** An optional quiet action at the end of the line (a link or a text button). */
		children?: Snippet;
		testid?: string;
	} = $props();
</script>

<div
	class="text-ink-soft flex min-h-15 items-center gap-3 rounded-[var(--r-card)] border-[1.5px] px-4 py-2 text-[0.9375rem]"
	data-testid={testid}
>
	<span class="line-icon grid shrink-0 place-items-center" aria-hidden="true">{@render icon()}</span
	>
	<!-- A long action goes under the sentence rather than squeezing it into a column of words. -->
	<span class="flex min-w-0 flex-1 flex-wrap items-center gap-x-3">
		<span class="min-w-0 flex-[1_1_9rem]">{text}</span>
		{#if children}{@render children()}{/if}
	</span>
</div>

<style>
	.line-icon :global(svg) {
		width: 18px;
		height: 18px;
	}
	/* The line is 60 px high, so a finger's 44 px fit its action without moving anything. */
	@media (pointer: coarse) {
		div :global(button),
		div :global(a) {
			display: inline-flex;
			align-items: center;
			min-height: 44px;
		}
	}
</style>
