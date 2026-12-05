<script lang="ts">
	import { Share2 } from '@lucide/svelte';
	import { formatDate } from '@famos/time';
	import { Button } from '@famos/ui/button';
	import { copyText } from '@famos/ui/clipboard';
	import { Menu, type MenuItem } from '@famos/ui/famos';
	import type { Occurrence } from '../contract/index.js';
	import { describeWhen, timeLabel } from './format.js';
	import { useCalendar } from './i18n.js';
	import {
		downloadFile,
		icsFileName,
		occurrenceIcs,
		occurrenceMessage,
		systemShare,
	} from './share.js';

	/**
	 * Share one date of an event with someone outside the family: as a message (its title, time
	 * and place) or as a calendar file. The phone's share sheet when there is one; otherwise the
	 * message is copied and the file downloads.
	 */
	let { occurrence }: { occurrence: Occurrence } = $props();
	const { app, t } = useCalendar();
	let said = $state('');
	let timer: ReturnType<typeof setTimeout> | undefined;
	$effect(() => () => clearTimeout(timer));

	function when(): string {
		const locale = app.dateLocale();
		if (occurrence.allDay) {
			return describeWhen(
				{ allDay: true, date: occurrence.startDate as string, endDate: occurrence.endDate },
				locale,
				t('all_day'),
			);
		}
		const start = occurrence.start as number;
		const day = new Intl.DateTimeFormat('en-CA', { timeZone: app.timeZone() }).format(start);
		const clock = (ms: number) => timeLabel(ms, app.timeZone(), locale, app.hourCycle());
		return `${formatDate(day, locale)}, ${clock(start)}–${clock(occurrence.end as number)}`;
	}

	async function shareMessage() {
		const text = occurrenceMessage(occurrence, when());
		if ((await systemShare({ text })) !== 'unavailable') return;
		// Said beside the button: a toast would sit under the phone's form sheet.
		said = t((await copyText(text)) ? 'share_copied' : 'share_copy_failed');
		clearTimeout(timer);
		timer = setTimeout(() => (said = ''), 5000);
	}

	async function shareFile() {
		const file = new File([occurrenceIcs(occurrence, Date.now())], icsFileName(occurrence.title), {
			type: 'text/calendar',
		});
		if ((await systemShare({ files: [file], title: occurrence.title })) !== 'unavailable') return;
		downloadFile(file);
	}

	const items: MenuItem[] = [
		{ id: 'message', label: t('share_message'), onselect: () => void shareMessage() },
		{ id: 'file', label: t('share_file'), onselect: () => void shareFile() },
	];
</script>

<span class="inline-flex flex-wrap items-center gap-2">
	<Menu
		{items}
		label={t('share_menu', { title: occurrence.title })}
		title={occurrence.title}
		cancelLabel={t('cancel')}
		align="start"
	>
		{#snippet trigger({ attrs })}
			<Button variant="outline" size="lg" data-testid="share-event" {...attrs}>
				<Share2 aria-hidden="true" />{t('share')}
			</Button>
		{/snippet}
	</Menu>
	<span class="text-ink-soft text-sm" role="status">{said}</span>
</span>
