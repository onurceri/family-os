<script lang="ts">
	import { CalendarPlus, Check, Image, MessageSquareText, Send, Share2 } from '@lucide/svelte';
	import { Button } from '@famos/ui/button';
	import { copyText } from '@famos/ui/clipboard';
	import { colorVars, Dialog, Sheet, wide } from '@famos/ui/famos';
	import type { Occurrence } from '../contract/index.js';
	import { useCalendar } from './i18n.js';
	import { type CardLook, type CardMode, drawCard, pageLook } from './share-card.js';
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
	let looks = $state<Record<CardMode, CardLook> | null>(null);
	const kindIcons = { picture: Image, text: MessageSquareText, file: CalendarPlus };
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
	function pick(next: ShareKind) {
		kind = next;
		said = '';
	}
	function onkindkey(e: KeyboardEvent) {
		const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
		if (!step) return;
		e.preventDefault();
		const at = SHARE_KINDS.indexOf(kind);
		const next = SHARE_KINDS[(at + step + SHARE_KINDS.length) % SHARE_KINDS.length] as ShareKind;
		pick(next);
		(e.currentTarget as HTMLElement).querySelector<HTMLElement>(`[data-kind="${next}"]`)?.focus();
	}

	function start() {
		kind = loadShareKind();
		cardMode = 'day';
		looks = { day: pageLook('day'), night: pageLook('night') };
		said = '';
		open = true;
	}

	// The card is drawn when the sheet opens, so the preview is the picture that is sent.
	$effect(() => {
		if (!open) return;
		let url = '';
		let gone = false;
		void drawCard(
			words,
			t('share_card_footer'),
			withExtension(name, 'png'),
			looks?.[cardMode] ?? pageLook(cardMode),
		)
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

{#snippet body()}
	<div class="grid gap-5" data-testid="share-sheet">
		<div
			role="radiogroup"
			aria-label={t('share_kind')}
			tabindex="-1"
			class="grid grid-cols-3 gap-2 outline-none"
			onkeydown={onkindkey}
		>
			{#each SHARE_KINDS as value (value)}
				{@const Icon = kindIcons[value]}
				<button
					type="button"
					role="radio"
					aria-checked={kind === value}
					tabindex={kind === value ? 0 : -1}
					data-kind={value}
					onclick={() => pick(value)}
					class="bg-idle text-ink-soft aria-checked:bg-surface aria-checked:text-ink aria-checked:shadow-lit aria-checked:ring-ink focus-visible:ring-info grid h-18 cursor-pointer place-items-center content-center gap-1.5 rounded-[var(--r-ctl)] px-1 transition-colors focus-visible:ring-2 focus-visible:outline-none aria-checked:ring-2 motion-reduce:transition-none"
				>
					<Icon class="size-5" aria-hidden="true" />
					<span class="block max-w-full truncate text-sm font-semibold"
						>{t(`share_kind_${value}`)}</span
					>
				</button>
			{/each}
		</div>

		<div class="grid h-72 place-items-center">
			{#if kind === 'picture'}
				{#if picture}
					<img
						src={picture.url}
						alt={text}
						class="shadow-lit max-h-72 w-auto max-w-full rounded-[var(--r-card)]"
						data-testid="share-picture"
					/>
				{/if}
			{:else if kind === 'text'}
				<p
					class="bg-idle w-full rounded-[var(--r-card)] rounded-ee-sm px-4 py-3 text-[0.9375rem] leading-relaxed break-words whitespace-pre-line"
					data-testid="share-text"
				>
					{text}
				</p>
			{:else}
				<div class="bg-idle flex w-full items-center gap-3 rounded-[var(--r-card)] px-4 py-3">
					<span class="bg-surface shadow-lit grid size-11 shrink-0 place-items-center rounded-lg">
						<CalendarPlus class="text-ink-soft size-5" aria-hidden="true" />
					</span>
					<div class="min-w-0">
						<p class="truncate text-[0.9375rem] font-semibold">{name}</p>
						<p class="text-ink-soft text-sm">{t('share_file_hint')}</p>
					</div>
				</div>
			{/if}
		</div>

		{#if looks}
			<!-- Kept in place for the other ways too, so the sheet does not change height. -->
			<div
				class="flex items-center justify-between gap-3"
				class:invisible={kind !== 'picture'}
				inert={kind !== 'picture'}
				role="radiogroup"
				aria-label={t('share_card_colours')}
			>
				<span
					class="text-ink-soft text-xs font-semibold tracking-widest uppercase"
					aria-hidden="true">{t('share_card_colours')}</span
				>
				<div class="flex gap-3">
					{#each ['day', 'night'] as const as mode (mode)}
						{@const look = looks[mode]}
						<button
							type="button"
							role="radio"
							aria-checked={cardMode === mode}
							aria-label={t(mode === 'day' ? 'share_card_light' : 'share_card_dark')}
							onclick={() => (cardMode = mode)}
							style="{colorVars('band', look.accent)}; {colorVars(
								'paper',
								look.surface,
							)}; {colorVars('mark', look.ink)}"
							class="ring-line aria-checked:ring-ink focus-visible:ring-info relative grid h-11 w-16 cursor-pointer grid-rows-[2fr_3fr] overflow-hidden rounded-lg ring-1 focus-visible:ring-2 focus-visible:outline-none aria-checked:ring-2"
						>
							<span class="bg-(--band)"></span>
							<span class="grid place-items-center bg-(--paper)">
								{#if cardMode === mode}<Check
										class="size-4 text-(--mark)"
										aria-hidden="true"
									/>{/if}
							</span>
						</button>
					{/each}
				</div>
			</div>
		{/if}

		<p class="text-ink-soft text-center text-xs">{t('share_private')}</p>
		<p class="text-center text-sm font-semibold empty:hidden" role="status">{said}</p>
	</div>
{/snippet}

{#if wide.current}
	<Dialog {open} title={t('share_title')} onclose={() => (open = false)}>
		{@render body()}
		{#snippet actions()}
			<Button variant="ghost" onclick={() => (open = false)}>{t('cancel')}</Button>
			<Button
				disabled={busy || (kind === 'picture' && !picture)}
				onclick={send}
				data-testid="share-send"
				>{#if sendable}<Send aria-hidden="true" />{/if}{sendLabel}</Button
			>
		{/snippet}
	</Dialog>
{:else}
	<Sheet
		{open}
		half
		title={t('share_title')}
		onclose={() => (open = false)}
		cancelLabel={t('cancel')}
		saveLabel={sendLabel}
		saveDisabled={busy || (kind === 'picture' && !picture)}
		onsave={send}
		testid="share-send-sheet"
	>
		{@render body()}
	</Sheet>
{/if}
