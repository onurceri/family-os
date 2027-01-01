<script lang="ts">
	/**
	 * A switch between two or three pages that belong together (Tasks and Shopping, Recipes and the
	 * meal plan), in the look of `Segmented` but made of links: each option has its own address.
	 * In a page head it goes in the `filter` slot, which puts it on its own line on a phone.
	 */
	let {
		pages,
		label,
		grow = false,
	}: {
		pages: readonly { href: string; label: string; current: boolean }[];
		/** What the pages are parts of, for screen readers. */
		label: string;
		/** The options share the width (a pane). */
		grow?: boolean;
	} = $props();
</script>

<nav class="switch" class:grow aria-label={label}>
	{#each pages as page (page.href)}
		<a href={page.href} aria-current={page.current ? 'page' : undefined}>{page.label}</a>
	{/each}
</nav>

<style>
	.switch {
		display: inline-flex;
		flex-wrap: wrap;
		padding: 3px;
		border-radius: var(--r-ctl);
		background: var(--idle);
		min-height: var(--ctl);
		max-width: 100%;
	}
	.grow {
		display: flex;
		width: 100%;
	}
	a {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: calc(var(--ctl) - 6px);
		max-width: 100%;
		padding: 2px 14px;
		border-radius: calc(var(--r-ctl) - 3px);
		font-size: 0.875rem;
		font-weight: 600;
		color: var(--ink-soft);
		text-align: center;
		text-decoration: none;
		overflow-wrap: anywhere;
	}
	.grow a {
		flex: 1 1 auto;
	}
	a[aria-current='page'] {
		background: var(--surface);
		color: var(--ink);
		box-shadow: var(--shadow-lit);
	}
	a:focus-visible {
		outline: none;
		box-shadow:
			0 0 0 2px var(--wall),
			0 0 0 4px var(--info);
	}
</style>
