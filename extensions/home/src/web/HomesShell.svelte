<script lang="ts">
	import { Button } from '@famos/ui/button';
	import { EmptyState, IconButton, ListDetail, ViewOnly } from '@famos/ui/famos';
	import { Plus } from '@lucide/svelte';
	import type { Snippet } from 'svelte';
	import { useHome } from './i18n.js';
	import HomesList from './HomesList.svelte';

	/**
	 * The Home page frame: title and "Add home" (in the list pane from 1024 px, in the head below),
	 * the list, and the chosen home. The add form lives in the
	 * panel or sheet and is reflected as `?new=1`.
	 */
	let { selectedId = '', item }: { selectedId?: string; item?: Snippet } = $props();
	const { app, t } = useHome();
	// Also for people who may only suggest a home: theirs waits for approval.
	const mayAdd = $derived(app.access('home.addHome') !== 'no');
	const adding = $derived(app.query().get('new') === '1');
	let empty = $state(false);
	let first = $state<string | undefined>();
	let status = $state<string | undefined>();
	const setAdding = (on: boolean) => app.setQuery({ new: on ? '1' : null }, { replace: !on });
</script>

{#snippet add()}
	{#if mayAdd}
		<Button class="max-md:size-11 max-md:p-0" onclick={() => setAdding(true)}>
			<Plus class="size-4" aria-hidden="true" />
			<span class="max-md:sr-only">{t('add_home')}</span>
		</Button>
	{:else}
		<ViewOnly />
	{/if}
{/snippet}

{#snippet paneAdd()}
	{#if mayAdd}
		<IconButton variant="outline" label={t('add_home')} onclick={() => setAdding(true)}
			><Plus /></IconButton
		>
	{:else}
		<ViewOnly />
	{/if}
{/snippet}

<ListDetail
	title={t('title')}
	subtitle={empty ? (mayAdd ? t('empty') : undefined) : status}
	actions={empty ? undefined : add}
	paneActions={paneAdd}
	selected={Boolean(selectedId)}
	empty={empty && !adding}
	{first}
>
	{#snippet emptyState()}
		<EmptyState
			art="home"
			title={mayAdd ? t('empty_title') : t('empty')}
			hint={mayAdd ? t('empty_hint') : undefined}
		>
			{#if mayAdd}
				<Button onclick={() => setAdding(true)}><Plus class="size-4" />{t('add_home')}</Button>
			{/if}
		</EmptyState>
	{/snippet}
	{#snippet list()}<HomesList
			{selectedId}
			{adding}
			onclosepanel={() => setAdding(false)}
			bind:empty
			bind:first
			bind:status
		/>{/snippet}
	{#snippet detail()}{#if item}{@render item()}{/if}{/snippet}
</ListDetail>
