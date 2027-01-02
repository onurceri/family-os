<script lang="ts">
	import { Check, LayoutDashboard, Plus, Undo2 } from '@lucide/svelte';
	import { Button } from '@famos/ui/button';
	import { EmptyState, Page } from '@famos/ui/famos';
	import { useApp } from '@famos/ui/app';
	import Slot from '@famos/ui/slot';
	import { appearance } from '#lib/appearance.svelte.js';
	import { t } from '#lib/i18n.svelte.js';
	import { toasts } from '#lib/toast.svelte.js';
	import { withBlock } from '#lib/today/blocks.js';
	import { compositionFor } from '#lib/today/compositions.js';
	import { TodayEditor } from '#lib/today/editor.svelte.js';
	import LoadFailed from '#lib/today/LoadFailed.svelte';
	import { TodayData } from '#lib/today/today-data.svelte.js';

	/**
	 * Today: one data layer, `TodayData` (the day, the cards and their reports, chores,
	 * the photo, settling), and the composition of the style in use, which only arranges it. What
	 * it shows is the person's choice (or the family's): a hidden block is simply not there, and
	 * the `...` of a block's label hides it, with Undo. With everything hidden the page says so.
	 */
	const data = new TodayData(useApp(), {
		hidden: () => appearance.hidden,
		hiddenKnown: () => appearance.loaded,
		layout: () => appearance.layout,
		hide: (block) => void hide(block),
	});
	const Composition = $derived(compositionFor(appearance.previewingStyle ?? appearance.style));

	const save = (hidden: string[] | null) =>
		appearance.setMyHidden(hidden).catch(() => toasts.show(t('error_generic')));

	/** Arranging, which only a style whose blocks move offers. */
	const editor = new TodayEditor();
	const style = $derived(appearance.previewingStyle ?? appearance.style);
	const arrangeable = $derived(style === 'broadsheet');
	const editing = $derived(editor.editing && arrangeable);
	/** What was taken away (or never added), to put back. */
	const addable = $derived(data.blocks.filter((b) => !data.shows(b.id)));

	async function hide(block: string) {
		const before = appearance.myHidden;
		const name = data.blockName(block);
		try {
			await appearance.setMyHidden(withBlock(appearance.hidden, block, false));
		} catch {
			toasts.show(t('error_generic'));
			return;
		}
		toasts.show(t('block_hidden', { name }), {
			label: t('block_undo'),
			run: () => void save(before),
		});
	}
</script>

<Page template="day">
	{#if editing}
		<header
			class="bg-shell text-on-shell sticky top-0 z-30 mb-5 flex items-center gap-x-2 rounded-2xl px-4 py-3 md:gap-x-4"
			data-testid="arrange-bar"
		>
			<div class="min-w-0 flex-1">
				<h1 class="type-record leading-tight wrap-anywhere hyphens-auto">
					<span class="md:hidden">{t('edit_title_short')}</span>
					<span class="max-md:hidden">{t('edit_today')}</span>
				</h1>
				<p class="text-shell-soft text-sm leading-snug">{t('edit_hint')}</p>
			</div>
			<button
				type="button"
				class="bar"
				aria-label={t('edit_undo')}
				disabled={!editor.canUndo}
				onclick={editor.undo}
			>
				<Undo2 class="size-5 md:size-4" aria-hidden="true" />
				<span class="max-md:hidden">{t('edit_undo')}</span>
			</button>
			{#if appearance.myLayout}
				<button type="button" class="bar max-md:!hidden" onclick={editor.reset}>
					{t('edit_reset')}
				</button>
			{/if}
			<button type="button" class="bar bg-on-shell text-shell" onclick={editor.done}>
				<Check class="size-4" aria-hidden="true" />{t('edit_done')}
			</button>
		</header>
	{/if}
	{#if data.nothingShown && !editing}
		<!-- The phone's bell stays: Today is where it lives. -->
		<div class="flex justify-end empty:hidden md:hidden"><Slot name="today.head" /></div>
		<EmptyState title={t('nothing_shown_title')} hint={t('nothing_shown_hint')} art="generic">
			<Button href="/settings/appearance#today-blocks" variant="primary"
				>{t('nothing_shown_action')}</Button
			>
		</EmptyState>
	{:else}
		<!-- A container (`today`): the styles step down to a narrower arrangement when larger text
		     leaves too little room for their columns. -->
		{#if data.loadFailed}<LoadFailed retry={() => location.reload()} />{/if}
		<div class="@container/today">
			<Composition {data} edit={arrangeable ? editor : undefined} />
		</div>
	{/if}
	{#if editing}
		<section class="border-line mt-8 border-t pt-4" aria-labelledby="addable-title">
			<h2 id="addable-title" class="mb-3 text-base font-bold">
				{t('edit_addable')}
				<span class="text-ink-soft font-semibold">{addable.length}</span>
			</h2>
			{#if addable.length === 0}
				<p class="text-ink-soft text-sm">{t('edit_addable_none')}</p>
			{:else}
				<ul class="m-0 flex list-none flex-wrap gap-2 p-0" data-testid="addable">
					{#each addable as block (block.id)}
						<li class="max-w-full">
							<Button variant="secondary" onclick={() => editor.show(block.id)}>
								{data.blockName(block.id)}<Plus class="size-4" aria-hidden="true" />
							</Button>
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	{:else if arrangeable && data.settled && !data.nothingShown}
		<div class="mt-8 flex justify-center">
			<Button variant="ghost" onclick={editor.start} data-testid="arrange-start">
				<LayoutDashboard class="size-4" aria-hidden="true" />{t('edit_today')}
			</Button>
		</div>
	{/if}
</Page>

<style>
	.bar {
		display: inline-flex;
		flex: none;
		align-items: center;
		justify-content: center;
		gap: 6px;
		min-width: 44px;
		min-height: 44px;
		padding: 0 12px;
		border-radius: 12px;
		font-size: 0.875rem;
		font-weight: 700;
	}
	.bar:hover:not(:disabled, .bg-on-shell) {
		background: var(--shell-2);
	}
	.bar:disabled {
		opacity: 0.5;
	}
</style>
