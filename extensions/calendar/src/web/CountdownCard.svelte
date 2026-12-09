<script lang="ts">
	import { BigNumber, TodaySection } from '@famos/ui/famos';
	import type { SlotProps } from '@famos/ui/slots';
	import { useNow } from '@famos/ui/now';
	import type { Countdowns } from '../contract/index.js';
	import { rowsAt, lineOf, numberOf, type CountdownWords } from './countdown.js';
	import { loadCountdowns } from './data.js';
	import { useCalendar } from './i18n.js';

	/**
	 * Today, notes band: the events marked "Count down to it" that have not started, nearest first,
	 * as a big day count with the title and date. The count is made again at the family's midnight.
	 */
	let { size, report }: SlotProps['dashboard.card'] = $props();
	const { app, t } = useCalendar();
	const clock = useNow(30_000);
	const now = $derived(clock.current);

	let data = $state<Countdowns>({ items: [], total: 0 });
	let loaded = $state(false);
	async function load() {
		try {
			data = await loadCountdowns();
		} catch {
			// Keep what is on screen; the next refresh tries again.
		} finally {
			loaded = true;
		}
	}
	$effect(() => {
		void load();
		// A repeating event moves on to its next date by itself.
		const refresh = setInterval(() => void load(), 5 * 60_000);
		const off = app.onEvent('calendar.', () => void load());
		return () => {
			clearInterval(refresh);
			off();
		};
	});

	const view = $derived(rowsAt(data.items, data.total, now, app.timeZone()));
	const total = $derived(view.rows.length + view.more);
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
	const calendarHref = $derived(app.isAppPath('/calendar') ? '/calendar' : undefined);
	// Reports only once loaded: the page keeps the last report while a card moves between columns.
	$effect(() => {
		if (loaded) report({ count: total, quietKey: '' });
	});
</script>

{#if size !== 'line' && view.rows.length > 0}
	<TodaySection
		title={t('countdown_title')}
		count={total > view.rows.length ? String(total) : undefined}
		href={calendarHref}
		more={t('nav')}
	>
		<ul class="grid gap-3.5" aria-label={t('countdown_title')}>
			{#each view.rows as row (row.id)}
				<li>
					<BigNumber
						value={row.daysLeft}
						text={numberOf(row, words)}
						aligned
						formatLocale={app.formatLocale()}
						title={row.title}
						detail={lineOf(row, words, format, false)}
					/>
				</li>
			{/each}
		</ul>
		{#if view.more > 0}
			<p class="text-ink-soft px-1 text-sm font-semibold">
				{t('countdown_more', { count: view.more })}
			</p>
		{/if}
	</TodaySection>
{/if}
