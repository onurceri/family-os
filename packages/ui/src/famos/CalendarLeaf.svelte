<script lang="ts">
	/** A date as a tear-off calendar leaf: the month on a colored band, the day below. */
	let { date, locale }: { date: string; locale: string } = $props();
	const at = $derived(Date.parse(`${date}T00:00:00Z`));
	const month = $derived(
		new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' }).format(at),
	);
	const day = $derived(
		new Intl.DateTimeFormat(locale, { day: 'numeric', timeZone: 'UTC' }).format(at),
	);
</script>

<span class="leaf" aria-hidden="true">
	<em>{month}</em>
	<b class="font-display">{day}</b>
</span>

<style>
	.leaf {
		display: block;
		width: 46px;
		flex: none;
		overflow: hidden;
		border-radius: 6px;
		background: var(--surface);
		box-shadow:
			0 0 0 1px var(--line),
			0 4px 0 -1px var(--idle),
			0 5px 0 -1px var(--line);
		text-align: center;
	}
	em {
		display: block;
		padding: 2px;
		background: var(--primary);
		color: var(--on-primary);
		font-size: 0.6875rem;
		font-style: normal;
		font-weight: 700;
		line-height: 1.3;
	}
	b {
		display: block;
		padding: 4px 0 5px;
		font-size: 1.5rem;
		font-weight: 600;
		line-height: 1;
		font-variant-numeric: tabular-nums;
	}
</style>
