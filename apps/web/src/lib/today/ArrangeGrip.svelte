<script lang="ts">
	import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, GripVertical } from '@lucide/svelte';
	import { Menu } from '@famos/ui/famos';
	import type { MenuItem } from '@famos/ui/famos';
	import { t } from '#lib/i18n.svelte.js';
	import type { Arrange } from './arrange.svelte.js';
	import type { Direction } from './layout.js';

	/** The grip of a block being arranged: drag it, press Enter on it, or open its menu. */
	let {
		arrange,
		id,
		class: className = '',
	}: { arrange: Arrange; id: string; class?: string } = $props();

	const name = $derived(arrange.name(id));
	const directions = $derived<[Direction, string, typeof ArrowUp][]>([
		['up', t('edit_move_up'), ArrowUp],
		['down', t('edit_move_down'), ArrowDown],
		...(arrange.count > 1
			? ([
					['left', t('edit_move_left'), ArrowLeft],
					['right', t('edit_move_right'), ArrowRight],
				] satisfies [Direction, string, typeof ArrowUp][])
			: []),
	]);
	const items = $derived<MenuItem[]>(
		directions.map(([direction, label]) => ({
			id: direction,
			label,
			disabled: !arrange.canStep(id, direction),
			onselect: () => arrange.move(id, direction),
		})),
	);
</script>

<Menu label={t('edit_move', { name })} title={name} cancelLabel={t('cancel')} {items}>
	{#snippet trigger({ attrs })}
		<button
			type="button"
			{...attrs}
			class="grid size-11 shrink-0 cursor-grab touch-none place-items-center rounded-xl select-none active:cursor-grabbing {className}"
			class:ring-2={arrange.carried === id}
			aria-label={t('edit_move', { name })}
			aria-pressed={arrange.carried === id}
			data-grip={id}
			onpointerdown={(e) => arrange.pointerdown(e, id)}
			onkeydown={(e) => arrange.keydown(e, id)}
			onblur={() => arrange.blur(id)}
			oncontextmenu={(e) => e.preventDefault()}
			onclick={() => {
				if (!arrange.clickEndsDrag() && arrange.carried === null) attrs.onclick();
			}}
		>
			<GripVertical class="size-5" aria-hidden="true" />
		</button>
	{/snippet}
</Menu>
