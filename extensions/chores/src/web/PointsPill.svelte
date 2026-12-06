<script lang="ts">
	import { Star } from '@lucide/svelte';

	/** What a chore earns (or a reward costs): a star and the number, on every viewer's tile. */
	let { points, small = false }: { points: number; small?: boolean } = $props();
</script>

<span
	class="bg-idle text-ink inline-flex items-center gap-[3px] rounded-full px-2 font-bold whitespace-nowrap tabular-nums {small
		? 'h-5 text-[0.6875rem]'
		: 'h-6 text-xs'}"
>
	<Star class="text-sun fill-sun size-[13px]" aria-hidden="true" />{points}
</span>
