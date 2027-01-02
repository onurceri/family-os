<script lang="ts">
	/**
	 * The one lit card of a record page: its nearest due date. A big number with its unit ("13",
	 * "days to go"), what is due and when, and one button to say it is done.
	 */
	let {
		figure,
		unit,
		title,
		when,
		onclick,
		actionLabel,
		onaction,
		expanded,
	}: {
		/** The big number; left out on the day itself. */
		figure?: string;
		/** What the number counts, or "Due today". */
		unit: string;
		title: string;
		when: string;
		/** Opens the thing (the title is a button then). */
		onclick?: () => void;
		actionLabel?: string;
		onaction?: () => void;
		/** For a button that opens a field below the card. */
		expanded?: boolean;
	} = $props();
</script>

<div class="lit" data-testid="lit-card">
	{#if figure}<span class="fig">{figure}</span>{/if}
	<div class="body">
		<span>{unit}</span>
		<h3>
			{#if onclick}
				<button type="button" class="open" {onclick}>{title}</button>
			{:else}{title}{/if}
		</h3>
		<span>{when}</span>
	</div>
	{#if actionLabel && onaction}
		<button type="button" class="act" onclick={onaction} aria-expanded={expanded}>
			<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
			{actionLabel}
		</button>
	{/if}
</div>

<style>
	.lit {
		display: flex;
		align-items: center;
		gap: 10px 16px;
		padding: 16px 18px;
		background: var(--accent);
		color: var(--on-accent);
		border-radius: var(--r-card);
	}
	.fig {
		font-family: var(--font-title);
		font-size: 2.75rem;
		font-weight: 700;
		line-height: 0.9;
		font-variant-numeric: tabular-nums;
	}
	.body {
		display: grid;
		flex: 1;
		min-width: 0;
		line-height: 1.35;
	}
	h3 {
		margin: 0;
		font-family: var(--font-title);
		font-size: 1.3125rem;
		font-weight: 700;
		line-height: 1.2;
		overflow-wrap: anywhere;
	}
	.open {
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	.act {
		display: inline-flex;
		flex: none;
		align-items: center;
		justify-content: center;
		gap: 8px;
		min-height: var(--ctl);
		padding: 0 14px;
		border: 0;
		border-radius: 10px;
		background: var(--on-accent);
		color: var(--accent);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}
	.act svg {
		width: 18px;
		height: 18px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2.2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	/* The title is one line of text: a finger gets 44 px around it. */
	@media (pointer: coarse) {
		.open {
			position: relative;
		}
		.open::after {
			content: '';
			position: absolute;
			inset: -10px 0;
		}
	}
	button:focus-visible {
		outline: 2px solid var(--info);
		outline-offset: 2px;
	}
</style>
