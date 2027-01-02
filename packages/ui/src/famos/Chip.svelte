<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import { colorVars } from '../colors.js';

	/**
	 * A small rounded choice or shortcut. `filter`: outlined, tinted with a `primary` ring when on
	 * (a toggle, aria-pressed).
	 * `member`: avatar in `lead`, the member `color` is the ring when on (a toggle). `preset`:
	 * outlined, a "+" in `lead`; it adds something when tapped (a plain button).
	 */
	let {
		variant = 'filter',
		on = false,
		color,
		count,
		lead,
		children,
		class: className = '',
		...rest
	}: {
		variant?: 'filter' | 'member' | 'preset';
		on?: boolean;
		/** Member colour (a CSS colour), used for the ring of a member chip. */
		color?: string;
		count?: number;
		lead?: Snippet;
		children: Snippet;
		class?: string;
	} & Omit<HTMLButtonAttributes, 'children'> = $props();
</script>

<button
	type="button"
	class="chip {variant} {className}"
	class:on={variant !== 'preset' && on}
	style={colorVars('m', color)}
	aria-pressed={variant === 'preset' ? undefined : on}
	{...rest}
>
	{#if lead}{@render lead()}{/if}
	{@render children()}
	{#if count !== undefined}<span class="n">{count}</span>{/if}
</button>

<style>
	.chip {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 36px;
		max-width: 100%;
		/* In a row that scrolls, a chip keeps its words on one line. */
		flex-shrink: 0;
		padding: 2px 12px;
		border: 0;
		border-radius: 999px;
		background: var(--surface);
		box-shadow: inset 0 0 0 1.5px var(--line);
		color: var(--ink);
		font: inherit;
		font-size: 0.875rem;
		font-weight: 600;
		line-height: 1.2;
		text-align: start;
		cursor: pointer;
		transition:
			background-color 150ms ease-out,
			color 150ms ease-out,
			box-shadow 150ms ease-out;
	}
	@media (pointer: coarse) {
		.chip {
			min-height: 44px;
		}
	}
	.on {
		background: var(--tint);
		color: var(--primary);
		box-shadow: inset 0 0 0 2px var(--primary);
	}
	.member {
		padding-inline-start: 4px;
	}
	.member.on {
		background: var(--surface);
		color: var(--ink);
		box-shadow:
			var(--shadow-lit),
			inset 0 0 0 2px var(--m, var(--ink));
	}
	.preset {
		background: transparent;
	}
	@media (hover: hover) {
		.preset:hover {
			background: var(--idle);
		}
	}
	.n {
		font-weight: 700;
		color: var(--ink-soft);
	}
	.chip :global(svg) {
		width: 16px;
		height: 16px;
	}
	.chip:focus-visible {
		outline: none;
		box-shadow:
			0 0 0 2px var(--wall),
			0 0 0 4px var(--info);
	}
	@media (prefers-reduced-motion: reduce) {
		.chip {
			transition: none;
		}
	}
</style>
