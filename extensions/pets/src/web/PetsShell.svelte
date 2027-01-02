<script lang="ts">
	import { Button } from '@famos/ui/button';
	import { EmptyState, IconButton, ListDetail, ViewOnly } from '@famos/ui/famos';
	import { Plus } from '@lucide/svelte';
	import type { Snippet } from 'svelte';
	import type { Species } from '../contract/index.js';
	import { usePets } from './i18n.js';
	import PetsList from './PetsList.svelte';

	/**
	 * The Pets page frame: title and "Add pet" (in the list pane from 1024 px, in the head below),
	 * the list, and the chosen pet. The add form lives in the
	 * panel or sheet and is reflected as `?new=1`.
	 */
	let { selectedId = '', item }: { selectedId?: string; item?: Snippet } = $props();
	const { app, t } = usePets();
	// Also for people who may only suggest a pet: theirs waits for approval.
	const mayAdd = $derived(app.access('pets.addPet') !== 'no');
	const adding = $derived(app.query().get('new') === '1');
	let empty = $state(false);
	let first = $state<string | undefined>();
	let status = $state<string | undefined>();
	// A starter opens the form with its kind already chosen.
	let startWith = $state<Species | undefined>();
	function setAdding(on: boolean, species?: Species) {
		startWith = species;
		app.setQuery({ new: on ? '1' : null }, { replace: !on });
	}
</script>

{#snippet add()}
	{#if mayAdd}
		<Button class="max-md:size-11 max-md:p-0" onclick={() => setAdding(true)}>
			<Plus class="size-4" aria-hidden="true" />
			<span class="max-md:sr-only">{t('add_pet')}</span>
		</Button>
	{:else}
		<ViewOnly />
	{/if}
{/snippet}

{#snippet paneAdd()}
	{#if mayAdd}
		<IconButton variant="outline" label={t('add_pet')} onclick={() => setAdding(true)}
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
			art="pets"
			title={mayAdd ? t('empty_title') : t('empty')}
			hint={mayAdd ? t('empty_hint') : undefined}
			startersTitle={t('starters_title')}
			starters={mayAdd
				? (['cat', 'dog', 'bird'] as const).map((species) => ({
						label: t(`species_${species}`),
						onclick: () => setAdding(true, species),
					}))
				: []}
		>
			{#if mayAdd}
				<Button onclick={() => setAdding(true)}><Plus class="size-4" />{t('add_pet')}</Button>
			{/if}
		</EmptyState>
	{/snippet}
	{#snippet list()}<PetsList
			{selectedId}
			{adding}
			{startWith}
			onclosepanel={() => setAdding(false)}
			bind:empty
			bind:first
			bind:status
		/>{/snippet}
	{#snippet detail()}{#if item}{@render item()}{/if}{/snippet}
</ListDetail>
