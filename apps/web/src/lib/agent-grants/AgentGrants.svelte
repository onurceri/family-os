<script lang="ts">
	import { Button } from '@famos/ui/button';
	import { ActionSheet, Card, type MenuItem, Notice, Section, Segmented } from '@famos/ui/famos';
	import { Check, ChevronRight } from '@lucide/svelte';
	import { t, tDynamic } from '#lib/i18n.svelte.js';
	import {
		type AgentLevel,
		type GrantArea,
		levelsFor,
		PART_LEVELS,
		readEverything,
	} from './agent-grants.js';
	import { areaName as nameOf, levelName as levelLabel } from './names.js';

	/**
	 * What a new key may do, one choice per area, and for an area that is granted in parts (the
	 * home) one per kind of thing, folded until opened. Everything starts off: the person opens
	 * what the app needs. In a wide container each choice is a segmented control beside its name;
	 * in a narrow one (a phone) it is one row with the level, and a tap picks from a sheet.
	 */
	let {
		areas,
		grants = $bindable(),
		error,
	}: { areas: GrantArea[]; grants: Record<string, AgentLevel>; error?: string | null } = $props();

	const options = (levels: AgentLevel[]) =>
		levels.map((level) => ({ value: level, label: levelLabel(level) }));
	const set = (key: string, level: string) => (grants = { ...grants, [key]: level as AgentLevel });
	const levelOf = (key: string) => grants[key] ?? 'off';
	const partsOn = (area: GrantArea) => area.parts.filter((part) => levelOf(part.id) !== 'off');
	const open = (area: GrantArea) => area.aiAccess !== 'off';
	const sorted = $derived(
		[...areas].sort((a, b) =>
			a.id === 'core' ? 1 : b.id === 'core' ? -1 : nameOf(a.id).localeCompare(nameOf(b.id)),
		),
	);

	/** The choice open in the sheet (narrow containers). */
	let picking = $state<{ key: string; name: string; levels: AgentLevel[] } | null>(null);
	const sheetItems = $derived.by<MenuItem[]>(() => {
		if (!picking) return [];
		const key = picking.key;
		return picking.levels.map((level) => ({
			id: level,
			label: levelLabel(level),
			icon: levelOf(key) === level ? checkIcon : undefined,
			onselect: () => set(key, level),
		}));
	});
</script>

{#snippet checkIcon()}<Check aria-hidden="true" />{/snippet}

{#snippet choice(key: string, name: string, levels: AgentLevel[])}
	<div class="hidden @xl:block">
		<Segmented
			label={name}
			size="sm"
			grow
			value={levelOf(key)}
			onchange={(level) => set(key, level)}
			options={options(levels)}
		/>
	</div>
{/snippet}

{#snippet narrow(key: string, name: string, levels: AgentLevel[], strong: boolean)}
	<button
		type="button"
		class="pick flex min-h-11 w-full items-center gap-3 text-start @xl:hidden"
		aria-label="{name}: {levelLabel(levelOf(key))}"
		onclick={() => (picking = { key, name, levels })}
	>
		<span class="min-w-0 flex-1 {strong ? 'font-semibold' : 'text-[0.9375rem]'}">{name}</span>
		<span class="text-sm {levelOf(key) === 'off' ? 'text-ink-soft' : 'font-semibold'}"
			>{levelLabel(levelOf(key))}</span
		>
		<ChevronRight class="text-ink-soft size-4 shrink-0" aria-hidden="true" />
	</button>
{/snippet}

<div data-testid="agent-grants">
	<Section label={t('mcp_grants_title')}>
		{#snippet actions()}
			<Button variant="ghost" size="sm" onclick={() => (grants = readEverything(grants, areas))}
				>{t('mcp_grants_read_all')}</Button
			>
		{/snippet}
		<p class="text-ink-soft max-w-prose text-sm leading-snug">{t('mcp_grants_hint')}</p>
		<Card rows>
			{#each sorted as area (area.id)}
				<div class="@container" data-testid="grant-{area.id}">
					<div
						class="grid items-center gap-x-6 gap-y-2 px-4 py-1.5 @lg:px-5 @xl:grid-cols-[minmax(0,1fr)_minmax(0,23rem)] @xl:py-3"
					>
						{#if open(area)}
							{@render narrow(area.id, nameOf(area.id), levelsFor(area), true)}
							<span class="hidden font-semibold @xl:block">{nameOf(area.id)}</span>
							{@render choice(area.id, nameOf(area.id), levelsFor(area))}
						{:else}
							<div class="grid min-w-0 gap-0.5 py-1.5 @xl:py-0">
								<span class="font-semibold">{nameOf(area.id)}</span>
								<small class="text-ink-soft text-sm leading-snug"
									>{t('mcp_grant_area_closed')}</small
								>
							</div>
							<a
								class="text-ink pb-1.5 text-sm font-semibold underline @xl:pb-0"
								href="/settings/ai/privacy">{t('mcp_grant_area_open')}</a
							>
						{/if}
						{#if area.parts.length > 0 && open(area)}
							<details
								class="bg-idle group col-span-full mb-1.5 rounded-[var(--r-item)] @xl:mb-0"
								data-testid="grant-parts-{area.id}"
							>
								<summary
									class="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-[var(--r-item)] px-3 text-sm outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--info)] [&::-webkit-details-marker]:hidden"
								>
									<ChevronRight
										class="size-4 shrink-0 transition-transform group-open:rotate-90"
										aria-hidden="true"
									/>
									<span class="min-w-0 flex-1 font-semibold">{t('mcp_grant_parts_title')}</span>
									<span class="text-ink-soft"
										>{t('mcp_grant_parts_count', {
											count: area.parts.length,
											on: partsOn(area).length,
										})}</span
									>
								</summary>
								<div class="grid gap-1 px-3 pb-3">
									<p class="text-ink-soft pb-1 text-[0.8125rem] leading-snug">
										{t('mcp_grant_parts_hint')}
									</p>
									{#each area.parts as part (part.id)}
										<div
											class="grid items-center gap-x-4 gap-y-1.5 @xl:grid-cols-[minmax(0,1fr)_minmax(0,18rem)] @xl:py-1"
										>
											{@render narrow(part.id, tDynamic(part.label), PART_LEVELS, false)}
											<span class="hidden text-[0.9375rem] @xl:block">{tDynamic(part.label)}</span>
											{@render choice(part.id, tDynamic(part.label), PART_LEVELS)}
										</div>
										{#if part.risk === 'high' && levelOf(part.id) !== 'off'}
											<Notice tone="warn">{t('mcp_grant_high_risk')}</Notice>
										{/if}
									{/each}
								</div>
							</details>
							{#if partsOn(area).length > 0}
								<div class="col-span-full pb-1.5 @xl:pb-0">
									<Notice tone="warn">{t('mcp_grant_responsibility')}</Notice>
								</div>
							{/if}
						{/if}
					</div>
				</div>
			{/each}
		</Card>
		{#if error}<p class="text-attention text-sm font-semibold" role="alert">{error}</p>{/if}
	</Section>
</div>

<ActionSheet
	open={picking !== null}
	title={picking?.name ?? ''}
	items={sheetItems}
	cancelLabel={t('cancel')}
	onclose={() => (picking = null)}
/>

<style>
	.pick {
		background: none;
		border: 0;
		padding: 0;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}
	.pick:focus-visible {
		outline: 2px solid var(--info);
		outline-offset: 2px;
		border-radius: 6px;
	}
</style>
