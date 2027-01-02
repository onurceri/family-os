<script lang="ts">
	import { Button } from '@famos/ui/button';
	import { t, tDynamic } from '#lib/i18n.svelte.js';
	import { Arrange } from './arrange.svelte.js';
	import ArrangeGrip from './ArrangeGrip.svelte';
	import { shows, type TodayBlock } from './blocks.js';
	import { keepColumns, resolveColumns, type TodayLayout } from './layout.js';
	import { sayMove } from './unit-name.js';
	import { broadsheetUnits, type UnitSource } from './units.js';

	/**
	 * Arranging a Today that is not on screen (the family's, a display's): its three columns as
	 * lists with grips, for what is not hidden there. Every move is saved at once.
	 */
	let {
		source,
		blocks,
		hidden,
		layout,
		onchange,
		resetLabel,
	}: {
		source: UnitSource;
		blocks: readonly TodayBlock[];
		hidden: readonly string[];
		/** What is arranged now (own, else followed). */
		layout: TodayLayout | null;
		/** The new arrangement (`null`: drop it). */
		onchange: (layout: TodayLayout | null) => void;
		/** The button that drops the arrangement, when there is one to drop. */
		resetLabel: string | undefined;
	} = $props();

	let root = $state<HTMLElement>();
	const units = $derived(broadsheetUnits(source, true));
	const offered = $derived(new Set(blocks.map((b) => b.id)));
	const movable = $derived(
		new Set(
			units
				.filter((u) => !u.fixed && u.blocks.some((b) => offered.has(b) && shows(hidden, b)))
				.map((u) => u.id),
		),
	);

	function nameOf(id: string): string {
		if (id === 'ahead') return t('home_ahead_title');
		const ids = id === 'foot' ? (units.find((u) => u.id === id)?.blocks ?? []) : [id];
		const names = ids.map((b) => {
			const block = blocks.find((x) => x.id === b);
			return block ? tDynamic(block.labelKey) : b;
		});
		return [...new Set(names)].join(', ');
	}

	const arrange = new Arrange({
		columns: () =>
			resolveColumns(layout?.columns, units).map((ids) => ids.filter((id) => movable.has(id))),
		save: (columns) => onchange({ ...layout, columns: keepColumns(layout?.columns, columns) }),
		name: nameOf,
		root: () => root,
		say: (what, id, place) => sayMove(nameOf(id), what, place, 3),
	});

	const titles = $derived([t('edit_column_left'), t('edit_column_middle'), t('edit_column_right')]);
</script>

<div class="relative grid gap-5" bind:this={root} data-testid="arrange-columns">
	{#each arrange.columns as ids, column (column)}
		<section class="grid gap-2">
			<h3 class="text-ink-soft text-xs font-bold tracking-wide uppercase">{titles[column]}</h3>
			<ul class="m-0 grid min-h-14 list-none content-start gap-2 p-0" data-drop-column={column}>
				{#each ids as id (id)}
					{@const drag = arrange.drag?.id === id ? arrange.drag : null}
					{#if arrange.slotBefore(column) === id}{@render slot()}{/if}
					<li
						class="border-line bg-surface flex min-h-14 items-center gap-2 rounded-xl border ps-4 pe-1.5"
						class:dragged={drag}
						style={drag ? `left:${drag.left}px;top:${drag.top}px;width:${drag.width}px` : undefined}
						data-unit={id}
					>
						<span class="min-w-0 flex-1 text-sm leading-tight font-bold wrap-anywhere hyphens-auto"
							>{nameOf(id)}</span
						>
						<ArrangeGrip {arrange} {id} class="text-ink-soft hover:bg-idle" />
					</li>
				{/each}
				{#if arrange.slotBefore(column) === ''}{@render slot()}{/if}
			</ul>
		</section>
	{/each}
	{#if resetLabel}
		<Button variant="ghost" onclick={() => onchange(null)}>{resetLabel}</Button>
	{/if}
	<p class="sr-only" aria-live="assertive">{arrange.message}</p>
</div>

{#snippet slot()}
	<li
		class="border-primary bg-tint text-primary grid min-h-14 place-items-center rounded-xl border-2 border-dashed text-sm font-bold"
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
