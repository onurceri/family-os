<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * A section heading: the name, a plain count,
	 * actions at the right (ghost buttons), then its content (rows or a card).
	 */
	let {
		label,
		count,
		level = 2,
		actions,
		children,
	}: {
		label: string;
		/** A number, or a short text such as "412 this year". Plain text, never a badge. */
		count?: number | string;
		level?: 2 | 3;
		actions?: Snippet;
		children?: Snippet;
	} = $props();
	const id = $props.id();
</script>

<section class="sec" aria-labelledby="{id}-t">
	<div class="head">
		<svelte:element this={`h${level}`} id="{id}-t" class="label">{label}</svelte:element>
		{#if count !== undefined}<span class="count">{count}</span>{/if}
		{#if actions}<span class="actions">{@render actions()}</span>{/if}
	</div>
	{@render children?.()}
</section>

<style>
	.sec {
		display: grid;
		gap: 10px;
		min-width: 0;
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 8px;
		min-height: 36px;
	}
	.label {
		margin: 0;
		font-family: var(--font-title);
		font-size: 1.1875rem;
		font-weight: 700;
		color: var(--ink);
		line-height: 1.2;
	}
	.count {
		font-size: 0.9375rem;
		font-weight: 500;
		color: var(--ink-soft);
	}
	.actions {
		margin-inline-start: auto;
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		align-items: center;
		max-width: 100%;
		min-width: 0;
		gap: 2px;
	}
	/* Ghost buttons placed here get the section-action size: 32 px, 13 px text. */
	.actions :global(button),
	.actions :global(a) {
		min-height: 32px;
		font-size: 0.875rem;
		color: var(--primary);
	}
	@media (pointer: coarse) {
		.actions :global(button),
		.actions :global(a) {
			min-height: 44px;
		}
	}
</style>
