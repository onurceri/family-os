<script lang="ts">
	import { Page, PageHeader, PageTabs, openPath } from '@famos/ui/famos';
	import type { Snippet } from 'svelte';
	import { useKitchen } from './i18n.js';

	/** The frame of the kitchen pages: title and the two tabs. */
	let {
		tab,
		headerActions,
		bare = false,
		children,
	}: {
		tab: 'recipes' | 'plan';
		headerActions?: Snippet;
		/** The recipes with their list pane: the pane holds the title and the tabs. */
		bare?: boolean;
		children: Snippet<[Snippet]>;
	} = $props();
	const { app, t } = useKitchen();

	const TABS = ['recipes', 'plan'] as const;
	const HREF = { recipes: '/kitchen', plan: '/kitchen/plan' } as const;
</script>

{#snippet tabs()}
	<PageTabs
		label={t('tabs_label')}
		current={tab}
		onselect={(id) => openPath(HREF[id as (typeof TABS)[number]])}
		tabs={TABS.map((id) => ({ id, label: t(`tab_${id}`) }))}
	/>
{/snippet}

<Page template="list-detail">
	{#if !bare}
		<PageHeader title={t('title')}>
			{#snippet actions()}
				{#if headerActions}{@render headerActions()}{/if}
			{/snippet}
		</PageHeader>
	{/if}

	<div class={bare ? 'contents' : 'grid gap-4'}>
		{#if !app.can('kitchen.view')}
			<div class="bg-idle grid gap-1 rounded-xl p-4">
				<p class="font-bold">{t('no_access')}</p>
			</div>
		{:else}
			{#if !bare}{@render tabs()}{/if}
			{@render children(tabs)}
		{/if}
	</div>
</Page>
