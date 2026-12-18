<script lang="ts">
	import { Button } from '@famos/ui/button';
	import {
		ActionSheet,
		Card,
		Dialog,
		type MenuItem,
		Section,
		Segmented,
		Switch,
	} from '@famos/ui/famos';
	import {
		Bot,
		Check,
		ChevronRight,
		DatabaseBackup,
		Eye,
		Hand,
		Lock,
		Minus,
		Monitor,
		Puzzle,
		Settings2,
		Sparkles,
		Trash2,
		TriangleAlert,
		User,
		Zap,
	} from '@lucide/svelte';
	import type { Component } from 'svelte';
	import { contributions } from '#lib/extensions.js';
	import { t, tDynamic } from '#lib/i18n.svelte.js';
	import {
		type AgentLevel,
		appliesAtOnce,
		areaCount,
		areaKey,
		chosenThings,
		type GrantArea,
		type GrantThing,
		levelOf,
		levelsFor,
		needsConfirm,
		opens,
		removesOf,
		summaryOf,
	} from './agent-grants.js';
	import { areaName, levelName } from './names.js';

	/**
	 * What a new key may do: per area (folded until opened), one level per kind of thing (events,
	 * shopping, thermostats), and one switch for deleting and removing. A thing's "N actions"
	 * lists exactly what it opens. Risky things ask to be confirmed. Everything starts off; a
	 * summary below says what the key allows. Areas only admins change come last, apart.
	 */
	let {
		areas,
		grants = $bindable(),
		error,
	}: { areas: GrantArea[]; grants: Record<string, AgentLevel>; error?: string | null } = $props();

	const GROUP_ICONS: Record<string, Component<{ class?: string }>> = {
		everyday: Sparkles,
		me: User,
		family: Settings2,
		displays: Monitor,
		ai: Bot,
		backups: DatabaseBackup,
		extensions: Puzzle,
	};
	const iconOf = (area: GrantArea): Component<{ class?: string }> =>
		(area.group ? GROUP_ICONS[area.group] : contributions.extension(area.id)?.nav?.[0]?.icon) ??
		Puzzle;
	const nameOf = (area: GrantArea) => areaName(area.id, area.group);
	const open = (area: GrantArea) => area.aiAccess !== 'off';

	const shown = $derived(
		areas.filter((area) => area.things.some((thing) => !thing.always) || !area.group),
	);
	const byName = (a: GrantArea, b: GrantArea) => nameOf(a).localeCompare(nameOf(b));
	// Extensions by name, then core's own groups in the order core lists them.
	const everyday = $derived([
		...shown.filter((a) => !a.admin && a.group === null).sort(byName),
		...shown.filter((a) => !a.admin && a.group !== null),
	]);
	const admin = $derived(shown.filter((a) => a.admin));
	const always = $derived(areas.flatMap((a) => a.things.filter((thing) => thing.always)));

	const set = (thing: GrantThing, level: AgentLevel) => (grants = { ...grants, [thing.id]: level });

	let confirming = $state<{ area: GrantArea; thing: GrantThing; level: AgentLevel } | null>(null);
	// A switch the person turned on is put back when they cancel the question it asked.
	let reset = $state(0);
	function cancelConfirm() {
		confirming = null;
		reset += 1;
	}
	function choose(area: GrantArea, thing: GrantThing, level: AgentLevel) {
		if (needsConfirm(thing, levelOf(grants, thing, area), level)) {
			confirming = { area, thing, level };
			return;
		}
		set(thing, level);
	}

	let showing = $state<{ area: GrantArea; thing: GrantThing } | null>(null);
	let picking = $state<{ area: GrantArea; thing: GrantThing } | null>(null);
	const sheetItems = $derived.by<MenuItem[]>(() => {
		if (!picking) return [];
		const { area, thing } = picking;
		return levelsFor(thing, area).map((level) => ({
			id: level,
			label: levelName(level),
			icon: levelOf(grants, thing, area) === level ? checkIcon : undefined,
			onselect: () => choose(area, thing, level),
		}));
	});

	const summary = $derived.by(() => {
		const entries = summaryOf(grants, areas);
		const named = (level: AgentLevel) =>
			entries
				.filter((e) => e.level === level)
				.map((e) => `${nameOf(e.area)}: ${tDynamic(e.thing.label)}`);
		return { direct: named('direct'), propose: named('propose'), read: named('read') };
	});
	const nothing = $derived(
		summary.direct.length + summary.propose.length + summary.read.length === 0,
	);
	const actionCount = (thing: GrantThing) =>
		t('mcp_grant_actions', { count: thing.reads.length + thing.changes.length });
</script>

{#snippet checkIcon()}<Check aria-hidden="true" />{/snippet}

{#snippet count(thing: GrantThing, area: GrantArea)}
	<button
		type="button"
		class="link"
		onclick={(event) => {
			event.preventDefault();
			showing = { area, thing };
		}}>{actionCount(thing)}</button
	>
{/snippet}

{#snippet areaRow(area: GrantArea)}
	{@const c = areaCount(grants, area)}
	{@const Icon = iconOf(area)}
	{@const removes = removesOf(area)}
	<details class="area" data-testid="grant-{areaKey(area)}">
		<summary class="head">
			<span class="disc" aria-hidden="true"><Icon class="size-[18px]" /></span>
			<span class="min-w-0 flex-1 font-semibold"
				>{nameOf(area)}{#if area.admin}<span class="badge">{t('mcp_grants_admin_badge')}</span
					>{/if}</span
			>
			{#if c.risky}<TriangleAlert
					class="text-attention size-4 shrink-0"
					aria-label={t('mcp_grant_risky_on')}
				/>{/if}
			<span class="text-sm {c.on === 0 ? 'text-ink-soft' : 'font-semibold'}"
				>{c.on === 0
					? levelName('off')
					: t('mcp_grant_parts_count', { on: c.on, count: c.total })}</span
			>
			<ChevronRight class="chev text-ink-soft size-4 shrink-0" aria-hidden="true" />
		</summary>
		<div class="body">
			{#if !open(area)}
				<div class="thing grid gap-1">
					<span class="text-ink-soft text-sm">{t('mcp_grant_area_closed')}</span>
					<a class="text-ink text-sm font-semibold underline" href="/settings/ai/privacy"
						>{t('mcp_grant_area_open')}</a
					>
				</div>
			{:else}
				{#each chosenThings(area) as thing (thing.id)}
					{@const level = levelOf(grants, thing, area)}
					{@const name = tDynamic(thing.label)}
					<div class="thing @container" data-testid="grant-thing-{thing.id}">
						<div class="grid items-center gap-x-5 gap-y-2 @lg:grid-cols-[minmax(0,1fr)_auto]">
							<div class="grid min-w-0 gap-0.5">
								<span class="flex items-center gap-1.5 font-semibold"
									>{#if thing.risk === 'high'}<TriangleAlert
											class="text-attention size-3.5 shrink-0"
											aria-hidden="true"
										/>{/if}{name}</span
								>
								<span class="text-ink-soft text-[0.8125rem] leading-snug"
									>{#if thing.what}{`${tDynamic(thing.what)} · `}{/if}{@render count(
										thing,
										area,
									)}</span
								>
							</div>
							<div class="hidden @lg:block">
								<!-- Built again when a question is cancelled, so it shows the level kept. -->
								{#key reset}
									<Segmented
										label={name}
										size="sm"
										value={level}
										onchange={(value) => choose(area, thing, value as AgentLevel)}
										options={levelsFor(thing, area).map((value) => ({
											value,
											label: levelName(value),
										}))}
									/>
								{/key}
							</div>
							<button
								type="button"
								class="pick flex min-h-11 w-full items-center gap-2 px-3 text-start @lg:hidden"
								aria-label="{name}: {levelName(level)}"
								onclick={() => (picking = { area, thing })}
							>
								<span
									class="min-w-0 flex-1 text-sm {level === 'off'
										? 'text-ink-soft'
										: 'font-semibold'}">{levelName(level)}</span
								>
								<ChevronRight class="text-ink-soft size-4" aria-hidden="true" />
							</button>
						</div>
					</div>
				{/each}
				{#if removes}
					{@const on = levelOf(grants, removes, area) !== 'off'}
					{@const switchId = `grant-removes-${areaKey(area)}`}
					<div class="thing flex items-center gap-4" data-testid="grant-thing-{removes.id}">
						<span class="grid min-w-0 flex-1 gap-0.5">
							<label for={switchId} class="flex cursor-pointer items-center gap-1.5 font-semibold"
								><Trash2 class="text-attention size-3.5 shrink-0" aria-hidden="true" />{t(
									'mcp_grant_delete',
								)}</label
							>
							<span class="text-ink-soft text-[0.8125rem] leading-snug"
								>{t('mcp_grant_delete_hint')} · {@render count(removes, area)}</span
							>
						</span>
						<label for={switchId} class="flex cursor-pointer">
							{#key reset}<Switch
									id={switchId}
									checked={on}
									label={t('mcp_grant_delete_label', { area: nameOf(area) })}
									onchange={(yes) => choose(area, removes, yes ? 'propose' : 'off')}
								/>{/key}
						</label>
					</div>
				{/if}
			{/if}
		</div>
	</details>
{/snippet}

<div class="grid gap-8" data-testid="agent-grants">
	<Section label={t('mcp_grants_title')}>
		<p class="text-ink-soft -mt-1 max-w-prose text-sm leading-snug">{t('mcp_grants_hint')}</p>
		<Card rows>
			{#each everyday as area (areaKey(area))}{@render areaRow(area)}{/each}
		</Card>
		{#if error}<p class="text-attention text-sm font-semibold" role="alert">{error}</p>{/if}
	</Section>

	{#if admin.length > 0}
		<Section label={t('mcp_grants_admin')}>
			<p class="text-ink-soft -mt-1 max-w-prose text-sm leading-snug">
				{t('mcp_grants_admin_hint')}
			</p>
			<Card rows>
				{#each admin as area (areaKey(area))}{@render areaRow(area)}{/each}
			</Card>
		</Section>
	{/if}

	<Section label={t('mcp_grants_summary_title')}>
		<Card pad>
			<div class="sum" data-testid="grant-summary">
				{#if nothing}
					<p class="text-ink-soft text-sm">{t('mcp_grants_summary_none')}</p>
				{/if}
				{#if summary.direct.length > 0}
					<div>
						<p class="sumh">
							<Zap class="size-4" aria-hidden="true" />{t('mcp_grants_summary_direct')}
						</p>
						<p class="list">{summary.direct.join(' · ')}</p>
					</div>
				{/if}
				{#if summary.propose.length > 0}
					<div>
						<p class="sumh">
							<Hand class="size-4" aria-hidden="true" />{t('mcp_grants_summary_propose')}
						</p>
						<p class="list">{summary.propose.join(' · ')}</p>
					</div>
				{/if}
				{#if summary.read.length > 0}
					<div>
						<p class="sumh">
							<Eye class="size-4" aria-hidden="true" />{t('mcp_grants_summary_read')}
						</p>
						<p class="list">{summary.read.join(' · ')}</p>
					</div>
				{/if}
				{#if always.length > 0}
					<p class="text-ink-soft text-[0.8125rem] leading-snug">
						{t('mcp_grants_summary_always', {
							things: always.map((thing) => tDynamic(thing.label)).join(', '),
						})}
					</p>
				{/if}
			</div>
		</Card>
	</Section>

	<p class="never">
		<Lock class="size-4 shrink-0 translate-y-0.5" aria-hidden="true" />
		<span>{t('mcp_grants_never')}</span>
	</p>
</div>

<ActionSheet
	open={picking !== null}
	title={picking ? `${nameOf(picking.area)}: ${tDynamic(picking.thing.label)}` : ''}
	items={sheetItems}
	cancelLabel={t('cancel')}
	onclose={() => (picking = null)}
/>

<Dialog
	open={showing !== null}
	title={showing
		? `${nameOf(showing.area)}: ${showing.thing.removes ? t('mcp_grant_delete') : tDynamic(showing.thing.label)}`
		: ''}
	onclose={() => (showing = null)}
>
	{#if showing}
		{@const thing = showing.thing}
		{@const level = levelOf(grants, thing, showing.area)}
		<div class="grid gap-4 text-sm" data-testid="grant-detail">
			{#if thing.reads.length > 0}
				<div>
					<p class="sumh"><Eye class="size-4" aria-hidden="true" />{t('mcp_grant_detail_see')}</p>
					<ul class="acts">
						{#each thing.reads as read (read)}
							<li class:on={opens(level, false)}>
								{#if opens(level, false)}<Check class="size-4" />{:else}<Minus
										class="size-4"
									/>{/if}{tDynamic(read)}
							</li>
						{/each}
					</ul>
				</div>
			{/if}
			{#if thing.changes.length > 0}
				<div>
					<p class="sumh">
						<Hand class="size-4" aria-hidden="true" />{t('mcp_grant_detail_change')}
					</p>
					<ul class="acts">
						{#each thing.changes as change (change.title)}
							<li class:on={opens(level, true)}>
								{#if opens(level, true)}<Check class="size-4" />{:else}<Minus
										class="size-4"
									/>{/if}<span
									>{tDynamic(change.title)}{#if opens(level, true)}<em
											>{appliesAtOnce(level, change)
												? t('mcp_grant_at_once')
												: t('mcp_grant_asks')}</em
										>{/if}</span
								>
							</li>
						{/each}
					</ul>
				</div>
			{/if}
		</div>
	{/if}
	{#snippet actions()}
		<Button variant="ghost" onclick={() => (showing = null)}>{t('mcp_grant_close')}</Button>
	{/snippet}
</Dialog>

<Dialog
	open={confirming !== null}
	title={confirming
		? confirming.thing.removes
			? t('mcp_grant_confirm_delete_title', { area: nameOf(confirming.area) })
			: t('mcp_grant_confirm_title', { thing: tDynamic(confirming.thing.label) })
		: ''}
	onclose={cancelConfirm}
>
	{#if confirming}
		<div class="grid gap-3 text-sm" data-testid="grant-confirm">
			{#if confirming.thing.part}
				<p>{t('mcp_grant_high_risk')}</p>
			{:else}
				<p>
					{confirming.area.admin ? t('mcp_grant_confirm_admin') : t('mcp_grant_confirm_undo')}
				</p>
				<p class="font-semibold">{t('mcp_grant_confirm_asks')}</p>
			{/if}
		</div>
	{/if}
	{#snippet actions()}
		<Button variant="ghost" onclick={cancelConfirm}>{t('cancel')}</Button>
		<Button
			variant="primary"
			onclick={() => {
				if (confirming) set(confirming.thing, confirming.level);
				confirming = null;
			}}>{t('mcp_grant_allow')}</Button
		>
	{/snippet}
</Dialog>

<style>
	.head {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 60px;
		padding: 10px 16px;
		cursor: pointer;
		list-style: none;
	}
	.head::-webkit-details-marker {
		display: none;
	}
	.head:focus-visible {
		outline: none;
		box-shadow: inset 0 0 0 2px var(--info);
	}
	.area[open] .head :global(.chev) {
		transform: rotate(90deg);
	}
	.disc {
		display: grid;
		place-items: center;
		width: 36px;
		height: 36px;
		flex-shrink: 0;
		border-radius: 999px;
		background: var(--idle);
	}
	.badge {
		margin-inline-start: 8px;
		padding: 1px 7px;
		border-radius: 999px;
		background: var(--idle);
		font-size: 0.75rem;
		font-weight: 600;
		color: var(--ink-soft);
		vertical-align: 1px;
	}
	.body {
		padding: 0 16px 8px 64px;
	}
	@media (max-width: 640px) {
		.body {
			padding-inline-start: 16px;
		}
	}
	.thing {
		padding: 12px 0;
		border-top: 1px solid color-mix(in srgb, var(--ink) 8%, transparent);
	}
	.link {
		border: 0;
		background: none;
		padding: 0;
		color: var(--ink-soft);
		font: inherit;
		text-decoration: underline;
		text-underline-offset: 3px;
		cursor: pointer;
	}
	.pick {
		border: 0;
		border-radius: var(--r-ctl);
		background: var(--idle);
		color: inherit;
		font: inherit;
		cursor: pointer;
	}
	.sum {
		display: grid;
		gap: 14px;
	}
	.sumh {
		display: flex;
		align-items: center;
		gap: 6px;
		margin: 0 0 4px;
		font-weight: 600;
	}
	.list {
		margin: 0;
		padding-inline-start: 22px;
		font-size: 0.875rem;
		line-height: 1.5;
	}
	.acts {
		display: grid;
		gap: 6px;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.acts li {
		display: flex;
		gap: 8px;
		align-items: flex-start;
		color: var(--ink-soft);
	}
	.acts li.on {
		color: var(--ink);
	}
	.acts li :global(svg) {
		flex-shrink: 0;
		margin-top: 1px;
	}
	.acts em {
		margin-inline-start: 6px;
		font-style: normal;
		color: var(--ink-soft);
		font-size: 0.8125rem;
	}
	.never {
		display: flex;
		gap: 10px;
		margin: 0;
		max-width: 65ch;
		font-size: 0.875rem;
		line-height: 1.45;
		color: var(--ink-soft);
	}
</style>
