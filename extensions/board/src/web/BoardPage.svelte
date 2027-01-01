<script lang="ts">
	import { Button } from '@famos/ui/button';
	import { EmptyState, Page, PageHeader, ViewOnly } from '@famos/ui/famos';
	import { useNow } from '@famos/ui/now';
	import { todayIn } from '@famos/time';
	import { Plus, X } from '@lucide/svelte';
	import { onDestroy, tick } from 'svelte';
	import type { BoardNote } from '../contract/index.js';
	import Composer from './Composer.svelte';
	import { loadNotes, markSeen, moveNote, notePhotoUrl, pinNote, removeNote } from './data.js';
	import { useBoard } from './i18n.js';
	import NoteCard from './NoteCard.svelte';
	import { type Box, gapAt, moveLocal, type Place, placeAt, stepPlace } from './order.js';

	/**
	 * The board: the family's notes as flat papers in columns, pinned ones first. The page's button
	 * writes a new note in place. Looking at the board marks the notes seen, once each. The author
	 * (or a manager) arranges notes by dragging them, with a mouse or a finger, or one step at a
	 * time from the note's menu.
	 */
	const { app, t } = useBoard();

	let notes = $state<BoardNote[]>([]);
	let loaded = $state(false);
	let loadError = $state(false);
	const clock = useNow();
	const now = $derived(clock.current);

	const canView = $derived(app.can('board.view'));
	// Posting and pinning, as the server decides them for this viewer; editing, moving and removing
	// a note also turn on who wrote it.
	const canPost = $derived(app.access('board.postNote') !== 'no');
	const canManage = $derived(app.access('board.pinNote') !== 'no');
	const me = $derived(app.me()?.id ?? null);

	let writing = $state(false);
	let editingId = $state<string | null>(null);
	let viewing = $state<BoardNote | null>(null);
	let closeButton = $state<HTMLButtonElement | null>(null);
	let opener: HTMLElement | null = null;

	/** Notes already reported as seen in this visit. */
	const reported = new Set<string>();

	async function load() {
		try {
			notes = await loadNotes();
			loadError = false;
		} catch {
			loadError = true;
		} finally {
			loaded = true;
		}
		// Looking at the board is seeing it; a note someone else wrote is reported once.
		if (!me || document.visibilityState === 'hidden') return;
		const unseen = notes
			.filter((note) => !note.seenBy.includes(me) && !reported.has(note.id))
			.map((note) => note.id);
		if (unseen.length === 0) return;
		for (const id of unseen) reported.add(id);
		void markSeen(unseen).catch(() => {
			for (const id of unseen) reported.delete(id);
		});
	}
	$effect(() => {
		if (!canView || app.offline()) return;
		void load();
		return app.onEvent('board.', () => void load());
	});

	const mayChange = (note: BoardNote) =>
		canManage || (canPost && me !== null && note.createdBy === me);

	async function pin(note: BoardNote) {
		try {
			await pinNote(note.id, !note.pinned);
			await load();
		} catch {
			app.toast(t('error'));
		}
	}
	async function remove(note: BoardNote) {
		try {
			await removeNote(note.id);
			app.toast(t('removed'));
			await load();
		} catch {
			app.toast(t('error'));
		}
	}

	/** Puts the note in its new place at once; the server's order follows with the next load. */
	async function commitMove(id: string, place: Place) {
		notes = moveLocal(notes, id, place);
		try {
			await moveNote(id, place);
		} catch {
			app.toast(t('error'));
			await load();
		}
	}

	let announcement = $state('');
	/** Move earlier or later from the menu; the focus stays on the note's menu. */
	async function step(note: BoardNote, by: -1 | 1) {
		const place = stepPlace(notes, note.id, by);
		if (!place) return;
		const moving = commitMove(note.id, place);
		announcement = '';
		await tick();
		announcement = t('moved');
		const item = boardEl?.querySelector<HTMLElement>(`[data-note-id="${note.id}"]`);
		const again = item?.querySelector<HTMLElement>(
			`[data-move="${by === -1 ? 'earlier' : 'later'}"]`,
		);
		(again ?? item?.querySelector<HTMLElement>('[data-menu]'))?.focus();
		await moving;
	}

	// Dragging: the note follows the pointer by `transform` only, and the boxes of the other notes
	// are measured once when it starts, so a pointer move reads no layout. A mouse drags after a
	// few pixels; a finger after holding the note for a moment (before that, it scrolls the page).
	let boardEl = $state<HTMLElement | null>(null);
	let draggingId = $state<string | null>(null);
	let dropAt = $state<{ id: string; edge: 'before' | 'after' } | null>(null);
	/** The notes below the gap in its column: they step down to open it (by transform). */
	let shifted = $state<ReadonlySet<string>>(new Set());
	type Drag = {
		id: string;
		item: HTMLElement;
		pointerId: number;
		touch: boolean;
		x0: number;
		y0: number;
		scroll0: number;
		x: number;
		y: number;
		boxes: Box[];
		place: Place | null;
		holdTimer?: ReturnType<typeof setTimeout>;
		frame?: number;
	};
	let drag: Drag | null = null;
	let swallowClick = false;
	const HOLD_MS = 350;
	const SLOP = 8;
	const EDGE = 64;

	function onPointerDown(event: PointerEvent) {
		if (drag || event.button !== 0 || !event.isPrimary) return;
		const target = event.target as HTMLElement;
		const item = target.closest<HTMLElement>('[data-note-id]');
		const note = item ? notes.find((n) => n.id === item.dataset.noteId) : undefined;
		if (!item || !note || !mayChange(note) || notes.length < 2) return;
		if (target.closest('button:not([data-drag-ok]), a, input, textarea, select, label')) return;
		const touch = event.pointerType !== 'mouse';
		drag = {
			id: note.id,
			item,
			pointerId: event.pointerId,
			touch,
			x0: event.clientX,
			y0: event.clientY,
			scroll0: window.scrollY,
			x: event.clientX,
			y: event.clientY,
			boxes: [],
			place: null,
		};
		if (touch) drag.holdTimer = setTimeout(startDrag, HOLD_MS);
		else event.preventDefault(); // no text selection while a mouse drags a note
		window.addEventListener('pointermove', onPointerMove);
		window.addEventListener('pointerup', onPointerUp);
		window.addEventListener('pointercancel', cancelDrag);
	}

	function startDrag() {
		if (!drag || draggingId) return;
		const d = drag;
		clearTimeout(d.holdTimer);
		const sx = window.scrollX;
		const sy = window.scrollY;
		d.boxes = [...(boardEl?.querySelectorAll<HTMLElement>('[data-note-id]') ?? [])]
			.filter((el) => el.dataset.noteId !== d.id)
			.map((el) => {
				const r = el.getBoundingClientRect();
				return {
					id: el.dataset.noteId ?? '',
					left: r.left + sx,
					right: r.right + sx,
					top: r.top + sy,
					bottom: r.bottom + sy,
				};
			});
		try {
			d.item.setPointerCapture(d.pointerId);
		} catch {
			// The pointer is already gone; the next event ends the drag.
		}
		draggingId = d.id;
		window.addEventListener('touchmove', holdStill, { passive: false });
		window.addEventListener('keydown', onDragKey);
		window.addEventListener('contextmenu', holdStill);
		d.frame = requestAnimationFrame(frame);
	}

	/** Once a finger drags a note, it no longer scrolls the page or opens a menu. */
	function holdStill(event: Event) {
		event.preventDefault();
	}

	function onPointerMove(event: PointerEvent) {
		if (!drag || event.pointerId !== drag.pointerId) return;
		drag.x = event.clientX;
		drag.y = event.clientY;
		if (draggingId) return;
		const far = Math.hypot(drag.x - drag.x0, drag.y - drag.y0) > SLOP;
		// A finger that moves before the hold scrolls the page; a mouse that moves starts the drag.
		if (far && drag.touch) endDrag();
		else if (far) startDrag();
	}

	/** One frame of a drag: scroll near the edges, move the paper, find the gap under it. */
	function frame() {
		const d = drag;
		if (!d || !draggingId) return;
		if (d.y < EDGE) window.scrollBy(0, -Math.ceil((EDGE - d.y) / 4));
		else if (d.y > window.innerHeight - EDGE)
			window.scrollBy(0, Math.ceil((d.y - window.innerHeight + EDGE) / 4));
		const dy = d.y - d.y0 + window.scrollY - d.scroll0;
		d.item.style.transform = `translate(${d.x - d.x0}px, ${dy}px) scale(1.02)`;
		const place = placeAt(notes, d.id, gapAt(d.boxes, d.x + window.scrollX, d.y + window.scrollY));
		const next =
			place === null
				? null
				: 'before' in place
					? { id: place.before, edge: 'before' as const }
					: { id: place.after, edge: 'after' as const };
		if (next?.id !== dropAt?.id || next?.edge !== dropAt?.edge) {
			dropAt = next;
			const at = next?.edge === 'before' ? d.boxes.find((b) => b.id === next.id) : undefined;
			shifted = new Set(
				at
					? d.boxes
							.filter((b) => Math.abs(b.left - at.left) < 4 && b.top >= at.top)
							.map((b) => b.id)
					: [],
			);
		}
		d.place = place;
		d.frame = requestAnimationFrame(frame);
	}

	function onPointerUp(event: PointerEvent) {
		if (!drag || event.pointerId !== drag.pointerId) return;
		const { id, place } = drag;
		const moved = draggingId !== null;
		endDrag();
		if (!moved) return;
		// The click that ends a drag does not open the photo.
		swallowClick = true;
		setTimeout(() => (swallowClick = false), 0);
		if (place) void commitMove(id, place);
	}

	function onDragKey(event: KeyboardEvent) {
		if (event.key !== 'Escape') return;
		event.preventDefault();
		event.stopPropagation();
		cancelDrag();
	}

	function cancelDrag() {
		endDrag();
	}

	function endDrag() {
		const d = drag;
		drag = null;
		if (!d) return;
		clearTimeout(d.holdTimer);
		if (d.frame !== undefined) cancelAnimationFrame(d.frame);
		d.item.style.transform = '';
		draggingId = null;
		dropAt = null;
		shifted = new Set();
		window.removeEventListener('pointermove', onPointerMove);
		window.removeEventListener('pointerup', onPointerUp);
		window.removeEventListener('pointercancel', cancelDrag);
		window.removeEventListener('touchmove', holdStill);
		window.removeEventListener('keydown', onDragKey);
		window.removeEventListener('contextmenu', holdStill);
	}
	onDestroy(endDrag);

	function onClickCapture(event: MouseEvent) {
		if (!swallowClick) return;
		event.preventDefault();
		event.stopPropagation();
	}

	async function openPhoto(note: BoardNote) {
		opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
		viewing = note;
		await tick();
		closeButton?.focus();
	}
	function closePhoto() {
		viewing = null;
		opener?.focus();
	}
	function onKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape' && viewing) closePhoto();
	}

	/** The line under the title: how many notes are up, or which one comes down today. */
	const status = $derived.by(() => {
		if (!loaded || loadError || notes.length === 0) return undefined;
		const today = todayIn(app.timeZone(), now);
		const ending = notes.find((note) => note.endsOn === today);
		const count = t('status_count', { count: notes.length });
		if (!ending) return count;
		const text = ending.text.split('\n')[0] ?? '';
		return `${count} ${t('status_ends_today', { text })}`;
	});

	function startWriting() {
		editingId = null;
		writing = true;
	}

	function done() {
		writing = false;
		editingId = null;
		void load();
	}
</script>

<svelte:window onkeydown={onKeydown} />

{#snippet actions()}
	{#if canPost}
		<Button onclick={startWriting} disabled={writing} data-testid="write-note">
			<Plus aria-hidden="true" />
			{t('new_note')}
		</Button>
	{:else}
		<ViewOnly />
	{/if}
{/snippet}

<Page template="board">
	<div class="board text-ink">
		{#if !canView}
			<PageHeader title={t('title')} />
			<div class="mx-auto max-w-[420px]">
				<EmptyState art="board" off title={t('no_access')} />
			</div>
		{:else}
			<PageHeader title={t('title')} subtitle={status} {actions} />
			<section bind:this={boardEl} aria-label={t('board_label')} data-testid="board">
				{#if loadError}
					<p class="text-ink mb-4 font-semibold" role="alert">{t('error')}</p>
				{/if}
				{#if loaded && !loadError && notes.length === 0 && !writing}
					<div data-testid="board-empty">
						<EmptyState
							art="board"
							title={t('empty_read_only')}
							hint={canPost ? t('empty_hint') : undefined}
						>
							{#if canPost}
								<Button onclick={startWriting}><Plus aria-hidden="true" />{t('new_note')}</Button>
							{/if}
						</EmptyState>
					</div>
				{:else}
					<!-- svelte-ignore a11y_no_static_element_interactions -->
					<div
						class="notes"
						class:dragging={draggingId !== null}
						onpointerdown={onPointerDown}
						onclickcapture={onClickCapture}
					>
						{#if writing}
							<div class="item writing">
								<Composer ondone={done} oncancel={() => (writing = false)} />
							</div>
						{/if}
						{#each notes as note, i (note.id)}
							{@const movable = mayChange(note)}
							<div
								class="item"
								class:movable={movable && notes.length > 1}
								class:lifted={draggingId === note.id}
								class:writing={editingId === note.id}
								class:shift={shifted.has(note.id)}
								data-note-id={note.id}
							>
								{#if dropAt?.id === note.id}
									<span class="drop {dropAt.edge}" aria-hidden="true" data-testid="drop-gap"></span>
								{/if}
								{#if editingId === note.id}
									<Composer {note} ondone={done} oncancel={() => (editingId = null)} />
								{:else}
									<NoteCard
										{note}
										{now}
										canEdit={mayChange(note)}
										canPin={canManage}
										canEarlier={notes[i - 1]?.pinned === note.pinned}
										canLater={notes[i + 1]?.pinned === note.pinned}
										onmove={step}
										onphoto={openPhoto}
										onedit={(n) => {
											writing = false;
											editingId = n.id;
										}}
										onpin={pin}
										onremove={remove}
									/>
								{/if}
							</div>
						{/each}
					</div>
				{/if}
				<p class="sr-only" aria-live="polite">{announcement}</p>
			</section>
		{/if}
	</div>
</Page>

{#if viewing}
	<!-- Over a photo the text color is the day one whatever the theme (like member initials). -->
	<div
		class="day bg-backdrop/90 fixed inset-0 z-50 grid place-items-center p-4"
		role="dialog"
		aria-modal="true"
		aria-label={t('view_photo')}
	>
		<button
			type="button"
			class="absolute inset-0 cursor-default"
			aria-label={t('close')}
			tabindex="-1"
			onclick={closePhoto}
		></button>
		<img
			src={notePhotoUrl(viewing.id, viewing.updatedAt)}
			alt={t('photo_alt')}
			class="relative max-h-full max-w-full rounded-lg object-contain"
		/>
		<button
			bind:this={closeButton}
			type="button"
			class="text-on-color bg-scrim focus-visible:ring-ring absolute top-3 right-3 grid size-12 place-items-center rounded-full focus-visible:ring-2"
			aria-label={t('close')}
			onclick={closePhoto}
		>
			<X class="size-6" aria-hidden="true" />
		</button>
	</div>
{/if}

<style>
	.board {
		container: cork / inline-size;
	}
	/* Masonry columns: two on a phone, up to five on a wide screen (by the board's own width). */
	.notes {
		columns: 2;
		column-gap: 0.75rem;
	}
	@container cork (width >= 560px) {
		.notes {
			columns: 3;
			column-gap: 0.875rem;
		}
	}
	@container cork (width >= 820px) {
		.notes {
			columns: 4;
		}
	}
	@container cork (width >= 1080px) {
		.notes {
			columns: 5;
		}
	}
	.item {
		position: relative;
		break-inside: avoid;
		margin-bottom: 0.75rem;
	}
	@container cork (width >= 560px) {
		.item {
			margin-bottom: 0.875rem;
		}
	}
	/* On a phone the paper being written takes the whole width (a column is too narrow for it). */
	@container cork (width < 560px) {
		.item.writing {
			column-span: all;
		}
	}
	.movable {
		cursor: grab;
		-webkit-touch-callout: none;
	}
	@media (pointer: coarse) {
		.movable {
			user-select: none;
		}
	}
	/* While a note is dragged, the notes below the gap step down to open it. */
	.dragging .item {
		transition: transform 120ms ease-out;
	}
	.item.shift {
		transform: translateY(1.5rem);
	}
	@media (prefers-reduced-motion: reduce) {
		.dragging .item {
			transition: none;
		}
	}
	/* The lifted note: above the others, with a shadow; it moves by transform only. */
	.dragging .item.lifted,
	.lifted {
		transition: none;
		z-index: 20;
		cursor: grabbing;
		will-change: transform;
	}
	.lifted :global(.paper) {
		box-shadow:
			var(--shadow-pop),
			0 22px 30px -12px color-mix(in srgb, var(--backdrop) 45%, transparent);
	}
	/* Where the note will land: an empty slot in the gap above (or below) a note. */
	.drop {
		position: absolute;
		left: 0;
		right: 0;
		height: 0.55rem;
		border-radius: 999px;
		background: color-mix(in srgb, var(--ink) 22%, transparent);
		outline: 2px dashed color-mix(in srgb, var(--ink) 55%, transparent);
		outline-offset: -1px;
		pointer-events: none;
	}
	.drop.before {
		top: -0.7rem;
	}
	.drop.after {
		bottom: -0.7rem;
	}
</style>
