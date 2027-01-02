<script lang="ts">
	import type { Snippet } from 'svelte';
	import Chip from './Chip.svelte';
	import EmptyArt from './EmptyArt.svelte';
	import type { EmptyArtName } from './empty-art.js';

	/**
	 * One shape for every empty page: one card, a
	 * window drawing of the area (`art`, or a 52 px disc with an icon), a line saying what the page is
	 * for, a line on what to do, the primary action, and up to three starters that open the form
	 * already filled in.
	 */
	let {
		title,
		hint,
		art,
		off = false,
		icon,
		children,
		starters = [],
		startersTitle,
	}: {
		title: string;
		hint?: string;
		/** The area's drawing; it takes the place of the icon. */
		art?: EmptyArtName;
		/** The window's light is off: the page cannot be shown. */
		off?: boolean;
		icon?: Snippet;
		/** The primary action (a Button). */
		children?: Snippet;
		/** Often added things; leave empty for someone who may not add. */
		starters?: readonly { label: string; onclick: () => void }[];
		/** The small line above them (already translated). */
		startersTitle?: string;
	} = $props();
</script>

<div class="empty" data-testid="empty-state">
	{#if art}<span class="art"><EmptyArt name={art} {off} /></span>
	{:else if icon}<span class="disc" aria-hidden="true">{@render icon()}</span>{/if}
	<h3>{title}</h3>
	{#if hint}<p>{hint}</p>{/if}
	{#if children}<div class="act">{@render children()}</div>{/if}
	{#if starters.length}
		{#if startersTitle}<p class="starters-title">{startersTitle}</p>{/if}
		<div class="starters">
			{#each starters.slice(0, 3) as starter (starter.label)}
				<Chip variant="preset" onclick={starter.onclick}>
					{#snippet lead()}<svg
							viewBox="0 0 24 24"
							width="14"
							height="14"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							stroke-linecap="round"
							aria-hidden="true"><path d="M5 12h14M12 5v14" /></svg
						>{/snippet}
					{starter.label}
				</Chip>
			{/each}
		</div>
	{/if}
</div>

<style>
	.empty {
		display: grid;
		justify-items: center;
		text-align: center;
		gap: 7px;
		padding: 44px 24px 40px;
		width: 100%;
		max-width: 640px;
		margin: 24px auto;
		background: var(--surface);
		border-radius: var(--r-panel);
		box-shadow: inset 0 0 0 1px var(--line);
	}
	.art {
		margin-bottom: 15px;
	}
	.disc {
		display: grid;
		place-items: center;
		width: 52px;
		height: 52px;
		border-radius: 50%;
		background: var(--idle);
		color: var(--ink);
	}
	.disc :global(svg) {
		width: 24px;
		height: 24px;
	}
	h3 {
		margin: 0;
		font-size: 1.5rem;
		line-height: 1.15;
		font-weight: 700;
		text-wrap: balance;
	}
	p {
		margin: 0;
		max-width: 44ch;
		font-size: 1rem;
		line-height: 1.45;
		color: var(--ink-soft);
		text-wrap: pretty;
	}
	.act {
		margin-top: 13px;
	}
	.starters-title {
		margin-top: 17px;
		font-size: 0.875rem;
	}
	.starters {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 8px;
		margin-top: 2px;
	}
</style>
