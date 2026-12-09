<script lang="ts">
	import { BigNumber, DisplaySection } from '@famos/ui/famos';
	import { useNow } from '@famos/ui/now';
	import { Hourglass } from '@lucide/svelte';
	import type { Countdowns } from '../contract/index.js';
	import { type CountdownWords, lineOf, numberOf, rowsAt } from './countdown.js';
	import { loadCountdowns } from './data.js';
	import { useCalendar } from './i18n.js';

	/**
	 * Family display widget: the events marked "Count down to it" that have not started, nearest
	 * first, with "+N" for the rest. Read-only; renders nothing when no event is counting down.
	 */
	// The widget is short already: it takes no `rows` into account.
	let { rows: _rows }: { rows?: number } = $props();
	const { app, t } = useCalendar();
	const clock = useNow(30_000);
	const now = $derived(clock.current);

	let data = $state<Countdowns>({ items: [], total: 0 });
	async function load() {
		try {
			data = await loadCountdowns();
		} catch {
			// Keep what is on screen; the next refresh tries again.
		}
	}
	$effect(() => {
		void load();
		const refresh = setInterval(() => void load(), 5 * 60_000);
		const off = app.onEvent('calendar.', () => void load());
		return () => {
			clearInterval(refresh);
			off();
		};
	});

	const view = $derived(rowsAt(data.items, data.total, now, app.timeZone()));
	const words: CountdownWords = {
		get today() {
			return t('countdown_today');
		},
		get tomorrow() {
			return t('countdown_tomorrow');
		},
		unit: (days) => t('countdown_unit', { count: days }),
		todayAt: (time) => t('countdown_today_at', { time }),
	};
	const format = $derived({
		timeZone: app.timeZone(),
		dateLocale: app.dateLocale(),
		hourCycle: app.hourCycle(),
	});
</script>

{#if view.rows.length > 0}
	<DisplaySection title={t('countdown_title')}>
		{#snippet icon()}<Hourglass class="text-info" />{/snippet}
		<ul class="grid gap-3.5">
			{#each view.rows as row (row.id)}
				<li>
					<BigNumber
						value={row.daysLeft}
						text={numberOf(row, words)}
						size={row.daysLeft === 0 ? '2.25rem' : '4.5rem'}
						aligned
						formatLocale={app.formatLocale()}
						title={row.title}
						detail={lineOf(row, words, format, true)}
					/>
				</li>
			{/each}
		</ul>
		{#if view.more > 0}<p class="text-ink-soft px-1 text-[0.8125rem]">+{view.more}</p>{/if}
	</DisplaySection>
{/if}
