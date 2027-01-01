<script lang="ts">
	import { PageHeader, PageSwitch, wide } from '@famos/ui/famos';
	import type { Snippet } from 'svelte';
	import { useLists } from './i18n.js';
	import { LIST_PAGES, type ListPage, listPagePath, rememberListPage } from './lists-page.js';

	/**
	 * The head of the Tasks and Shopping pages. On a wide window the sidebar has both pages, so the
	 * head is the page's name, a line on how it stands, and its actions. Narrower (one Lists tab) the
	 * title is "Lists" with a switch between the two under it. The open page is remembered for the
	 * Lists tab.
	 */
	let {
		page,
		subtitle,
		actions,
		filter,
	}: {
		page: ListPage;
		subtitle?: string;
		actions?: Snippet;
		/** What narrows the page: in the head on a wide window, under it on a narrower one. */
		filter?: Snippet;
	} = $props();
	const { t } = useLists();
	const titleOf = (p: ListPage) => t(p === 'tasks' ? 'tasks' : 'shopping');
	const pages = $derived(
		LIST_PAGES.map((p) => ({ href: listPagePath(p), label: titleOf(p), current: p === page })),
	);

	$effect(() => rememberListPage(page));
</script>

{#snippet switcher()}
	<PageSwitch {pages} label={t('nav')} />
{/snippet}

{#if wide.current}
	<PageHeader title={titleOf(page)} {subtitle} {actions} {filter} />
{:else}
	<PageHeader title={t('nav')} {subtitle} {actions} filter={switcher} />
	{#if filter}<div class="mb-4 flex justify-end">{@render filter()}</div>{/if}
{/if}
