<script lang="ts">
	/**
	 * Progress toward a goal. The member's colour fills it (it says whose it is; never a state
	 * colour), on a track of `ink-soft`.
	 */
	let {
		percent,
		color,
		height = 8,
		label,
	}: { percent: number; color: string; height?: number; label: string } = $props();
</script>

<div
	role="progressbar"
	aria-label={label}
	aria-valuemin={0}
	aria-valuemax={100}
	aria-valuenow={percent}
	class="bg-ink-soft/20 overflow-hidden rounded-full"
	style:height="{height}px"
>
	<div class="h-full rounded-full" style:width="{percent}%" style:background-color={color}></div>
</div>
