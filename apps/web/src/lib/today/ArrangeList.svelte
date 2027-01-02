<script lang="ts">
	import {
		CalendarDays,
		CalendarRange,
		CheckCheck,
		Clock,
		CloudSun,
		Image,
		Inbox,
		LayoutGrid,
		Sun,
		Users,
		X,
	} from '@lucide/svelte';
	import { t } from '#lib/i18n.svelte.js';
	import { Arrange } from './arrange.svelte.js';
	import ArrangeGrip from './ArrangeGrip.svelte';
	import type { TodayEditor } from './editor.svelte.js';
	import { keepAbsent } from './layout.js';
	import type { TodayData } from './today-data.svelte.js';
	import { sayMove, unitName } from './unit-name.js';
	import { type BroadsheetUnit, movableUnits } from './units.js';

	/**
	 * Arranging on a narrow screen: one list with grips, in the order of the phone's one column.
	 * It is kept by itself, so moving something here leaves the wide screen's columns alone.
	 */
	let {
		data,
		edit,
		units,
		order,
		empty,
	}: {
		data: TodayData;
		edit: TodayEditor;
		units: BroadsheetUnit[];
		/** The kept order, if any. */
		order: string[] | undefined;
		/** Whether a unit has nothing in it just now. */
		empty: (id: string) => boolean;
	} = $props();

	let root = $state<HTMLElement>();
	const movable = $derived(movableUnits(data, units));
	const ids = $derived.by(() => {
		const byDefault = movable.toSorted((a, b) => a.o - b.o).map((u) => u.id);
		if (!order) return byDefault;
		return order.filter((id) => byDefault.includes(id));
	});
	const unitOf = (id: string) => movable.find((u) => u.id === id);
	const nameOf = (id: string) => {
		const unit = unitOf(id);
		return unit ? unitName(data, unit) : id;
	};

	const arrange = new Arrange({
		columns: () => [ids],
		save: (columns) =>
			void edit.arrange({ phone: keepAbsent(data.layout?.phone, columns[0] ?? []) }),
		name: nameOf,
		root: () => root,
		say: (what, id, place) => sayMove(nameOf(id), what, place, 1),
		fits: () => true,
	});

	const ICONS: Record<string, typeof Clock> = {
		clock: Clock,
		weather: CloudSun,
		photo: Image,
		next: Sun,
		day: CalendarDays,
		family: Users,
		needs: Inbox,
		nextDays: CalendarRange,
		done: CheckCheck,
	};
</script>

<div class="relative" bind:this={root} data-testid="arrange-list">
	<ul class="m-0 grid list-none gap-2.5 p-0" data-drop-column="0">
		{#each arrange.columns[0] ?? [] as id (id)}
			{@const Icon = ICONS[id] ?? LayoutGrid}
			{@const drag = arrange.drag?.id === id ? arrange.drag : null}
			{#if arrange.slotBefore(0) === id}{@render slot()}{/if}
			<li
				class="border-line bg-surface flex min-h-16 items-center gap-3 rounded-2xl border ps-3 pe-2"
				class:dragged={drag}
				style={drag ? `left:${drag.left}px;top:${drag.top}px;width:${drag.width}px` : undefined}
				data-unit={id}
			>
				<span class="bg-tint text-primary grid size-9 shrink-0 place-items-center rounded-lg">
					<Icon class="size-5" aria-hidden="true" />
				</span>
				<span class="grid min-w-0 flex-1">
					<span class="text-sm leading-tight font-bold wrap-anywhere hyphens-auto"
						>{nameOf(id)}</span
					>
					{#if empty(id)}<span class="text-ink-soft text-xs">{t('edit_empty')}</span>{/if}
				</span>
				<button
					type="button"
					class="text-ink-soft hover:bg-idle grid size-11 shrink-0 place-items-center rounded-xl"
					aria-label={t('edit_remove', { name: nameOf(id) })}
					onclick={() => edit.hide(unitOf(id)?.blocks ?? [id])}
				>
					<X class="size-5" aria-hidden="true" />
				</button>
				<ArrangeGrip {arrange} {id} class="text-ink-soft hover:bg-idle" />
			</li>
		{/each}
		{#if arrange.slotBefore(0) === ''}{@render slot()}{/if}
	</ul>
	<p class="sr-only" aria-live="assertive">{arrange.message}</p>
</div>

{#snippet slot()}
	<li
		class="border-primary bg-tint text-primary grid min-h-16 place-items-center rounded-2xl border-2 border-dashed text-sm font-bold"
		aria-hidden="true"
	>
		{t('edit_drop_here')}
	</li>
{/snippet}

<style>
	.dragged {
		position: absolute;
		/* Above the sticky bar and the sidebar. */
		z-index: 40;
		rotate: -2deg;
		box-shadow: 0 18px 40px color-mix(in srgb, var(--ink) 25%, transparent);
	}
</style>
