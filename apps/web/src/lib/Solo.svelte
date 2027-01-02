<script lang="ts">
	import { EmptyArt, type EmptyArtName } from '@famos/ui/famos';
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n.svelte.js';

	/**
	 * The frame of a page with one thing to do before signing in: the window drawing on the dark
	 * half, the form on the other. On a phone the drawing is the header and the form a sheet
	 * under it.
	 */
	let {
		art,
		note,
		noteTestid,
		children,
	}: {
		art: EmptyArtName;
		/** Under the drawing: the family's name, or how far along this is. */
		note?: string | null | undefined;
		noteTestid?: string;
		children: Snippet;
	} = $props();
</script>

<div class="solo">
	<header>
		<p class="brand font-title">
			<img src="/favicon.svg" alt="" width="36" height="36" />
			{t('app_name')}
		</p>
		<div class="drawing"><EmptyArt name={art} /></div>
		{#if note}<p class="note" data-testid={noteTestid}>{note}</p>{/if}
	</header>
	<main>
		<div class="form">{@render children()}</div>
	</main>
</div>

<style>
	.solo {
		display: grid;
		grid-template-rows: auto 1fr;
		min-height: 100vh;
		min-height: 100dvh;
		background: var(--shell);
	}
	header {
		display: grid;
		justify-items: center;
		gap: 10px;
		padding: calc(20px + env(safe-area-inset-top)) 18px 40px;
		color: var(--on-shell);
	}
	.brand {
		display: flex;
		align-items: center;
		gap: 11px;
		justify-self: start;
		font-size: 1.25rem;
		font-weight: 700;
	}
	.drawing :global(.art) {
		width: 120px;
		height: 84px;
	}
	.note {
		color: var(--on-shell);
		opacity: 0.8;
		font-size: 0.9375rem;
		text-align: center;
	}
	main {
		min-width: 0;
		padding: 24px 18px calc(32px + env(safe-area-inset-bottom));
		border-radius: 22px 22px 0 0;
		background: var(--wall);
	}
	.form {
		width: 100%;
		max-width: 28.75rem;
		margin-inline: auto;
	}
	@media (min-width: 900px) {
		.solo {
			grid-template-columns: minmax(0, 46.5%) minmax(0, 1fr);
			grid-template-rows: minmax(100vh, auto);
			grid-template-rows: minmax(100dvh, auto);
			background: var(--wall);
		}
		header {
			position: sticky;
			top: 0;
			align-self: start;
			grid-template-rows: auto 1fr auto;
			height: 100vh;
			height: 100dvh;
			padding: 40px 48px;
			background: var(--shell);
		}
		.drawing {
			grid-row: 2;
			align-self: center;
			width: min(100%, 25rem);
		}
		.drawing :global(.art) {
			width: 100%;
			height: auto;
		}
		.note {
			grid-row: 3;
			justify-self: start;
		}
		main {
			display: grid;
			align-content: center;
			padding: 40px 48px;
			border-radius: 0;
		}
		.form {
			margin-inline: 0 auto;
			padding-inline-start: 40px;
		}
	}
</style>
