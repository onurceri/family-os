<script lang="ts">
	import { Button } from '@famos/ui/button';
	import { EmptyState, Notice, Page, PageHeader, ViewOnly } from '@famos/ui/famos';
	import { useNow } from '@famos/ui/now';
	import { todayIn } from '@famos/time';
	import { Plus, X } from '@lucide/svelte';
	import { onDestroy, tick } from 'svelte';
	import type { BoardNote } from '../contract/index.js';
	import Composer from './Composer.svelte';
	import { loadNotes, markSeen, moveNote, notePhotoUrl, pinNote, removeNote } from './data.js';
	import { useBoard } from './i18n.js';
	import NoteCard from './NoteCard.svelte';
	import { columnsFor, layout, slotAt, textWidth } from './masonry.js';
	import { moveLocal, type Place, placeAt, stepPlace } from './order.js';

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
	const today = $derived(todayIn(app.timeZone(), now));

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
		void today; // a note may have ended with the day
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

	// The papers are laid out by their measured heights (masonry.ts). While one is dragged, the
	// others already stand as they will after the drop; a dashed place shows where it lands.
	let boardEl = $state<HTMLElement | null>(null);
	let notesEl = $state<HTMLElement | null>(null);
	let width = $state(0);
	/** Each paper's height, by note id (`writing` is the new one). */
	let heights = $state<Record<string, number>>({});
	const WRITING = 'writing';
	/** The narrowest column (in `textWidth` pixels) that shows the form's choices whole. */
	const COMPOSER_MIN = 210;
	let draggingId = $state<string | null>(null);
	let dragPlace = $state<Place | null>(null);
	const order = $derived(draggingId && dragPlace ? moveLocal(notes, draggingId, dragPlace) : notes);
	/** The board's width as the text sees it, read again whenever the board is resized. */
	const room = $derived(
		width > 0
			? textWidth(width, Number.parseFloat(getComputedStyle(document.documentElement).fontSize))
			: 0,
	);
	const columns = $derived(columnsFor(room));
	const gap = $derived(room < 560 ? 12 : 14);
	const keys = $derived([...(writing ? [WRITING] : []), ...order.map((note) => note.id)]);
	// On a phone, or with large text, a column is too narrow for the paper being written: it takes
	// the whole width.
	const narrow = $derived((room - gap * (columns - 1)) / columns < COMPOSER_MIN);
	const isFull = (key: string) => narrow && (key === WRITING || key === editingId);
	const placed = $derived(
		layout(
			keys.map((key) => ({ height: heights[key] ?? 0, full: isFull(key) })),
			columns,
			width,
			gap,
		),
	);
	const boxOf = $derived(new Map(keys.map((key, i) => [key, placed.boxes[i]])));
	// Set one by one, so writing them never clears the transform of a lifted paper.
	function at(key: string, side: 'left' | 'top' | 'width'): string | undefined {
		const box = width > 0 ? boxOf.get(key) : undefined;
		return box && `${box[side]}px`;
	}
	const measured = (key: string) => (el: HTMLElement) => {
		const observer = new ResizeObserver(() => (heights[key] = el.offsetHeight));
		observer.observe(el);
		return () => observer.disconnect();
	};
	// Papers glide to their places, but not on their first laying out.
	let settled = $state(false);
	$effect(() => {
		if (settled || width === 0 || placed.height === 0) return;
		const frame = requestAnimationFrame(() => (settled = true));
		return () => cancelAnimationFrame(frame);
	});

	// A mouse drags after a few pixels; a finger after holding the note for a moment (before that,
	// it scrolls the page).
	type Drag = {
		id: string;
		item: HTMLElement;
		pointerId: number;
		touch: boolean;
		x0: number;
		y0: number;
		x: number;
		y: number;
		/** Where on the paper it was taken hold of. */
		dx: number;
		dy: number;
		/** How far the page could scroll when the note was lifted. */
		room: number;
		/** The place last chosen, and where on the board the pointer was then. */
		slot: number;
		at: { x: number; y: number };
		holdTimer?: ReturnType<typeof setTimeout>;
		frame?: number;
	};
	let drag: Drag | null = null;
	let swallowClick = false;
	const HOLD_MS = 350;
	const SLOP = 8;
	const EDGE = 64;
	/** The pointer travels this far before the papers rearrange again, so they never flicker. */
	const SETTLE = 16;

	function onPointerDown(event: PointerEvent) {
		// Nothing is rearranged while a note is being written.
		if (drag || writing || editingId || event.button !== 0 || !event.isPrimary) return;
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
			x: event.clientX,
			y: event.clientY,
			dx: 0,
			dy: 0,
			room: 0,
			slot: -1,
			at: { x: 0, y: 0 },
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
		const rect = d.item.getBoundingClientRect();
		d.dx = d.x0 - rect.left;
		d.dy = d.y0 - rect.top;
		try {
			d.item.setPointerCapture(d.pointerId);
		} catch {
			// The pointer is already gone; the next event ends the drag.
		}
		// The lifted paper can stick out below the board: scrolling after it would never end.
		d.room = document.documentElement.scrollHeight - window.innerHeight;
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

	/** One frame of a drag: scroll near the edges, find the place under the pointer, move the paper. */
	function frame() {
		const d = drag;
		if (!d || !draggingId || !notesEl) return;
		if (d.y < EDGE) window.scrollBy(0, -Math.ceil((EDGE - d.y) / 4));
		else if (d.y > window.innerHeight - EDGE) {
			const wanted = Math.ceil((d.y - window.innerHeight + EDGE) / 4);
			const by = Math.min(wanted, d.room - window.scrollY);
			if (by > 0) window.scrollBy(0, by);
		}
		const board = notesEl.getBoundingClientRect();
		const x = d.x - board.left;
		const y = d.y - board.top;
		// Measured on the board, so scrolling under a still pointer moves the place too.
		if (d.slot < 0 || Math.hypot(x - d.at.x, y - d.at.y) > SETTLE) {
			const slot = slotAt(placed.boxes, columns, width, gap, x, y);
			if (slot !== d.slot) {
				d.slot = slot;
				d.at = { x, y };
				dragPlace = placeAt(notes, d.id, slot);
			}
		}
		const box = boxOf.get(d.id);
		if (box)
			d.item.style.transform = `translate(${x - d.dx - box.left}px, ${y - d.dy - box.top}px) scale(1.03)`;
		d.frame = requestAnimationFrame(frame);
	}

	function onPointerUp(event: PointerEvent) {
		if (!drag || event.pointerId !== drag.pointerId) return;
		const { id } = drag;
		const place = dragPlace;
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
		dragPlace = null;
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
		const ending = notes.find((note) => note.endsOn === today);
		const count = t('status_count', { count: notes.length });
		if (!ending) return count;
		// The sentence adds its own full stop.
		const text = (ending.text.split('\n')[0] ?? '').replace(/[.\s]+$/, '');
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
	{#if canPost && loaded && !loadError && notes.length === 0 && !writing}
		<!-- The empty board has its own button. -->
	{:else if canPost}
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
					<div class="mb-4 grid justify-items-start gap-2">
						<Notice tone="alert">{t('load_failed')}</Notice>
						<Button variant="outline" size="sm" onclick={load}>{t('load_retry')}</Button>
					</div>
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
						bind:this={notesEl}
						bind:clientWidth={width}
						class="notes"
						class:laid={width > 0}
						class:settled
						style:height={width > 0 ? `${placed.height}px` : undefined}
						onpointerdown={onPointerDown}
						onclickcapture={onClickCapture}
					>
						{#if draggingId}
							<div
								class="item landing"
								style:left={at(draggingId, 'left')}
								style:top={at(draggingId, 'top')}
								style:width={at(draggingId, 'width')}
								style:height="{heights[draggingId] ?? 0}px"
								aria-hidden="true"
								data-testid="drop-gap"
							></div>
						{/if}
						{#if writing}
							<div
								class="item"
								style:left={at(WRITING, 'left')}
								style:top={at(WRITING, 'top')}
								style:width={at(WRITING, 'width')}
								{@attach measured(WRITING)}
							>
								<Composer ondone={done} oncancel={() => (writing = false)} />
							</div>
						{/if}
						{#each notes as note, i (note.id)}
							{@const movable = mayChange(note)}
							<div
								class="item"
								class:movable={movable && notes.length > 1}
								class:lifted={draggingId === note.id}
								data-note-id={note.id}
								style:left={at(note.id, 'left')}
								style:top={at(note.id, 'top')}
								style:width={at(note.id, 'width')}
								{@attach measured(note.id)}
							>
								{#if editingId === note.id}
									<Composer {note} ondone={done} oncancel={() => (editingId = null)} />
								{:else}
									<NoteCard
										{note}
										{now}
										dragging={draggingId !== null}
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
	/* Before the board's width is known the papers stand in a plain grid. */
	.notes {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
		align-items: start;
		gap: 0.75rem;
	}
	.notes.laid {
		display: block;
		position: relative;
	}
	.laid .item {
		position: absolute;
	}
	.settled .item {
		transition:
			left 200ms ease-out,
			top 200ms ease-out,
			transform 200ms ease-out;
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
	/* The lifted note: above the others, with a shadow; it follows the pointer at once. */
	.settled .item.lifted {
		transition: none;
	}
	.item.lifted {
		z-index: 20;
		cursor: grabbing;
		will-change: transform;
	}
	.item.lifted :global(.paper.board) {
		box-shadow:
			var(--shadow-pop),
			0 22px 30px -12px color-mix(in srgb, var(--backdrop) 45%, transparent);
	}
	/* Where the note will land. */
	.landing {
		border: 2px dashed color-mix(in srgb, var(--ink) 45%, transparent);
		border-radius: var(--radius-lg);
		background: color-mix(in srgb, var(--ink) 7%, transparent);
		pointer-events: none;
	}
	@media (prefers-reduced-motion: reduce) {
		.settled .item {
			transition: none;
		}
	}
</style>
