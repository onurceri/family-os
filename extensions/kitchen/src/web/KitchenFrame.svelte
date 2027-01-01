<script lang="ts">
	import { Page, PageSwitch } from '@famos/ui/famos';
	import type { Snippet } from 'svelte';
	import { useKitchen } from './i18n.js';

	/** The frame of the kitchen pages: the head with the switch between recipes and the plan. */
	let {
		tab,
		title,
		subtitle,
		headerActions,
		bare = false,
		children,
	}: {
		tab: 'recipes' | 'plan';
		/** In place of "Kitchen" (the plan's week). */
		title?: string;
		subtitle?: string;
		headerActions?: Snippet;
		/** The recipes with their list pane: the pane holds the title and the switch. */
		bare?: boolean;
		children: Snippet<[Snippet]>;
	} = $props();
	const { app, t } = useKitchen();

	const pages = $derived(
		(['recipes', 'plan'] as const).map((id) => ({
			href: id === 'plan' ? '/kitchen/plan' : '/kitchen',
			label: t(`tab_${id}`),
			current: tab === id,
		})),
	);
	const allowed = $derived(app.can('kitchen.view'));
</script>

{#snippet paneSwitch()}
	<PageSwitch {pages} label={t('tabs_label')} grow />
{/snippet}

{#snippet headSwitch()}
	<PageSwitch {pages} label={t('tabs_label')} />
{/snippet}

{#snippet actions()}
	{#if headerActions}{@render headerActions()}{/if}
{/snippet}

<Page
	template="list-detail"
	title={bare ? undefined : (title ?? t('title'))}
	{subtitle}
	actions={headerActions ? actions : undefined}
	filter={allowed ? headSwitch : undefined}
>
	<div class={bare ? 'contents' : 'grid gap-4'}>
		{#if !allowed}
			<div class="bg-idle grid gap-1 rounded-xl p-4">
				<p class="font-bold">{t('no_access')}</p>
			</div>
		{:else}
			{@render children(paneSwitch)}
		{/if}
	</div>
</Page>
