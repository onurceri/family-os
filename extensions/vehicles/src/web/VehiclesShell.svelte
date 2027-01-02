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
	let status = $state<string | undefined>();
	// A starter opens the form with its name already filled in.
	let startWith = $state<string | undefined>();
	function setAdding(on: boolean, name?: string) {
		startWith = name;
		app.setQuery({ new: on ? '1' : null }, { replace: !on });
	}
</script>

{#snippet add()}
	{#if mayAdd}
		<Button class="max-md:size-11 max-md:p-0" onclick={() => setAdding(true)}>
			<Plus class="size-4" aria-hidden="true" />
			<span class="max-md:sr-only">{t('add_vehicle')}</span>
		</Button>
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
	subtitle={empty ? (mayAdd ? t('empty') : undefined) : status}
	actions={empty ? undefined : add}
	paneActions={paneAdd}
	selected={Boolean(selectedId)}
	empty={empty && !adding}
	{first}
>
	{#snippet emptyState()}
		<EmptyState
			art="vehicles"
			title={mayAdd ? t('empty_title') : t('empty')}
			hint={mayAdd ? t('empty_hint') : undefined}
			startersTitle={t('starters_title')}
			starters={mayAdd
				? (['car', 'motorbike', 'bicycle'] as const).map((kind) => ({
						label: t(`starter_${kind}`),
						onclick: () => setAdding(true, t(`starter_${kind}`)),
					}))
				: []}
		>
			{#if mayAdd}
				<Button onclick={() => setAdding(true)}><Plus class="size-4" />{t('add_vehicle')}</Button>
			{/if}
		</EmptyState>
	{/snippet}
	{#snippet list()}<VehiclesList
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
