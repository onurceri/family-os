<script lang="ts">
	import { CalendarPlus, Share2 } from '@lucide/svelte';
	import { Button } from '@famos/ui/button';
	import { copyText } from '@famos/ui/clipboard';
	import { Dialog, Segmented } from '@famos/ui/famos';
	import type { Occurrence } from '../contract/index.js';
	import { useCalendar } from './i18n.js';
	import { type CardMode, drawCard, pageLook } from './share-card.js';
	import {
		canSystemShare,
		downloadFile,
		icsFileName,
		loadShareKind,
		occurrenceIcs,
		SHARE_KINDS,
		type ShareKind,
		shareMessage,
		shareWords,
		saveShareKind,
		systemShare,
		withExtension,
	} from './share.js';

	/**
	 * Share one date of an event with someone outside the family: a picture card, a text message or
	 * a calendar file, previewed before it goes. Send opens the phone's share sheet; where the
	 * browser cannot share that kind, the picture and the file download and the text is copied.
	 */
	let { occurrence }: { occurrence: Occurrence } = $props();
	const { app, t } = useCalendar();

	let open = $state(false);
	let kind = $state<ShareKind>('picture');
	// The card goes to someone else once, so its colours are picked here, not taken from the page.
	let cardMode = $state<CardMode>('day');
	let picture = $state<{ file: File; url: string } | null>(null);
	let said = $state('');
	let busy = $state(false);

	const words = $derived(
		shareWords(occurrence, {
			locale: app.dateLocale(),
			timeZone: app.timeZone(),
			hourCycle: app.hourCycle(),
			allDay: t('all_day'),
		}),
	);
	const text = $derived(shareMessage(words));
	const name = $derived(icsFileName(occurrence.title));
	const calendarFile = $derived(
		new File([occurrenceIcs(occurrence, Date.now())], name, { type: 'text/calendar' }),
	);

	const payload = (k: ShareKind): ShareData | null =>
		k === 'text'
			? { text }
			: k === 'file'
				? { files: [calendarFile], title: occurrence.title }
				: picture
					? { files: [picture.file], title: occurrence.title }
					: null;
	const sendable = $derived.by(() => {
		const data = payload(kind);
		return data ? canSystemShare(data) : false;
	});
	const sendLabel = $derived(
		sendable
			? t('share_send')
			: t(
					kind === 'text'
						? 'share_copy_text'
						: kind === 'file'
							? 'share_download_file'
							: 'share_save_picture',
				),
	);
	const options = $derived(
		SHARE_KINDS.map((value) => ({ value, label: t(`share_kind_${value}`) })),
	);

	function start() {
		kind = loadShareKind();
		cardMode = 'day';
		said = '';
		open = true;
	}

	// The card is drawn when the sheet opens, so the preview is the picture that is sent.
	$effect(() => {
		if (!open) return;
		let url = '';
		let gone = false;
		void drawCard(words, t('share_card_footer'), withExtension(name, 'png'), pageLook(cardMode))
			.then((file) => {
				if (gone) return;
				url = URL.createObjectURL(file);
				picture = { file, url };
			})
			.catch(() => {
				// No canvas here: the other two ways still work.
				if (!gone && kind === 'picture') kind = 'text';
			});
		return () => {
			gone = true;
			picture = null;
			if (url) URL.revokeObjectURL(url);
		};
	});

	async function send() {
		const data = payload(kind);
		if (!data || busy) return;
		busy = true;
		saveShareKind(kind);
		try {
			const result = await systemShare(data);
			if (result === 'shared') open = false;
			if (result !== 'unavailable') return;
			if (kind === 'text') {
				said = t((await copyText(text)) ? 'share_copied' : 'share_copy_failed');
				return;
			}
			downloadFile(kind === 'file' ? calendarFile : (picture as { file: File }).file);
			open = false;
		} finally {
			busy = false;
		}
	}
</script>

<Button variant="outline" size="lg" data-testid="share-event" onclick={start}>
	<Share2 aria-hidden="true" />{t('share')}
</Button>

<Dialog {open} title={t('share_title')} onclose={() => (open = false)}>
	<div class="grid gap-3" data-testid="share-sheet">
		<Segmented
			{options}
			bind:value={kind}
			label={t('share_kind')}
			grow
			onchange={() => (said = '')}
		/>
		<div class="bg-idle grid min-h-40 place-items-center rounded-xl p-3">
			{#if kind === 'picture'}
				{#if picture}
					<img
						src={picture.url}
						alt={text}
						class="max-h-[45vh] w-auto max-w-full rounded-lg shadow-sm"
						data-testid="share-picture"
					/>
				{/if}
			{:else if kind === 'text'}
				<p
					class="bg-surface w-full rounded-lg p-3 text-sm break-words whitespace-pre-line shadow-sm"
					data-testid="share-text"
				>
					{text}
				</p>
			{:else}
				<div class="bg-surface flex w-full items-center gap-3 rounded-lg p-3 shadow-sm">
					<CalendarPlus class="text-ink-soft size-8 shrink-0" aria-hidden="true" />
					<div class="min-w-0">
						<p class="truncate text-sm font-semibold">{name}</p>
						<p class="text-ink-soft text-xs">{t('share_file_hint')}</p>
					</div>
				</div>
			{/if}
		</div>
		{#if kind === 'picture'}
			<Segmented
				options={[
					{ value: 'day', label: t('share_card_light') },
					{ value: 'night', label: t('share_card_dark') },
				]}
				bind:value={cardMode}
				label={t('share_card_colours')}
				size="sm"
				grow
			/>
		{/if}
		<p class="text-ink-soft text-xs">{t('share_private')}</p>
		<p class="text-sm font-semibold empty:hidden" role="status">{said}</p>
	</div>
	{#snippet actions()}
		<Button variant="ghost" onclick={() => (open = false)}>{t('cancel')}</Button>
		<Button
			disabled={busy || (kind === 'picture' && !picture)}
			onclick={send}
			data-testid="share-send">{sendLabel}</Button
		>
	{/snippet}
</Dialog>
