<script lang="ts">
	/**
	 * Totals of an overview: a card with two to four facts, each a small label above a
	 * value in the style's display face (`type-figure`), so the numbers carry the page's voice.
	 */
	let {
		items,
		label,
	}: {
		items: { label: string; value: string }[];
		/** Accessible name of the group (already translated). */
		label?: string;
	} = $props();
</script>

<dl class="facts" aria-label={label} data-surface="card">
	{#each items as item (item.label)}
		<div>
			<dt>{item.label}</dt>
			<dd class="type-figure">{item.value}</dd>
		</div>
	{/each}
</dl>

<style>
	.facts {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr));
		gap: 1px;
		margin: 0;
		overflow: hidden;
		background: var(--line);
		border: 1px solid var(--line);
		border-radius: var(--r-card);
		color: var(--ink);
	}
	div {
		display: grid;
		align-content: start;
		gap: 2px;
		min-width: 0;
		padding: 14px 16px;
		background: var(--surface);
	}
	dt {
		font-size: 0.84375rem;
		color: var(--ink-soft);
	}
	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}
</style>
