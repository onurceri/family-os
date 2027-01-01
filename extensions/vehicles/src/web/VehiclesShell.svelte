<script lang="ts">
	import { Button } from '@famos/ui/button';
	import { EmptyState, IconButton, ListDetail, ViewOnly } from '@famos/ui/famos';
	import { Plus } from '@lucide/svelte';
	import type { Snippet } from 'svelte';
	import { useVehicles } from './i18n.js';
	import VehiclesList from './VehiclesList.svelte';

	/**
	 * The Vehicles page frame: title and "Add vehicle" (in the list pane from 1024 px, in the head below),
	 * the list, and the chosen vehicle. The add form lives in the
	 * panel or sheet and is reflected as `?new=1`.
	 */
	let { selectedId = '', item }: { selectedId?: string; item?: Snippet } = $props();
	const { app, t } = useVehicles();
	// Also for people who may only suggest a vehicle: theirs waits for approval.
	const mayAdd = $derived(app.access('vehicles.addVehicle') !== 'no');
	const adding = $derived(app.query().get('new') === '1');
	let empty = $state(false);
	let first = $state<string | undefined>();
	const setAdding = (on: boolean) => app.setQuery({ new: on ? '1' : null }, { replace: !on });
</script>

{#snippet add()}
	{#if mayAdd}
		<Button onclick={() => setAdding(true)}><Plus class="size-4" />{t('add_vehicle')}</Button>
	{:else}
		<ViewOnly />
	{/if}
{/snippet}

{#snippet paneAdd()}
	{#if mayAdd}
		<IconButton variant="outline" label={t('add_vehicle')} onclick={() => setAdding(true)}
			><Plus /></IconButton
		>
	{:else}
		<ViewOnly />
	{/if}
{/snippet}

<ListDetail
	title={t('title')}
	actions={empty ? undefined : add}
	paneActions={paneAdd}
	selected={Boolean(selectedId)}
	empty={empty && !adding}
	{first}
>
	{#snippet emptyState()}
		<EmptyState art="vehicles" title={t('empty')} hint={mayAdd ? t('empty_hint') : undefined}>
			{#if mayAdd}
				<Button onclick={() => setAdding(true)}><Plus class="size-4" />{t('add_vehicle')}</Button>
			{/if}
		</EmptyState>
	{/snippet}
	{#snippet list()}<VehiclesList
			{selectedId}
			{adding}
			onclosepanel={() => setAdding(false)}
			bind:empty
			bind:first
		/>{/snippet}
	{#snippet detail()}{#if item}{@render item()}{/if}{/snippet}
</ListDetail>
