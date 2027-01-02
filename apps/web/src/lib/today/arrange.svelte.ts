import { tick } from 'svelte';
import {
	type Direction,
	type Fits,
	fits as fitsColumns,
	moveTo,
	type Place,
	placeOf,
	step,
} from './layout.js';

export interface ArrangeOptions {
	/** What stands where now, without what cannot move. */
	columns: () => string[][];
	save: (columns: string[][]) => void;
	name: (id: string) => string;
	/** The element that holds the columns (`data-drop-column`) and units (`data-unit`). */
	root: () => HTMLElement | undefined;
	/** What the live region says. */
	say: (what: 'picked' | 'at' | 'dropped' | 'cancelled', id: string, place: Place | null) => string;
	fits?: Fits;
}

interface Drag {
	id: string;
	to: Place;
	left: number;
	top: number;
	width: number;
	height: number;
}

/** A finger must rest this long before a block lifts. */
const HOLD_MS = 250;
const EDGE = 72;

const KEYS: Record<string, Direction> = {
	ArrowUp: 'up',
	ArrowDown: 'down',
	ArrowLeft: 'left',
	ArrowRight: 'right',
};

function scrollerOf(el: HTMLElement): Element {
	for (let node = el.parentElement; node; node = node.parentElement) {
		const { overflowY } = getComputedStyle(node);
		if (/auto|scroll/.test(overflowY) && node.scrollHeight > node.clientHeight) return node;
	}
	return document.scrollingElement ?? document.documentElement;
}

/**
 * Moving blocks between and within columns: by dragging a grip (pointer events, so a finger
 * works too), by keyboard (Enter picks up, arrows move, Enter drops, Esc puts back) and one
 * step at a time from the grip's menu.
 */
export class Arrange {
	readonly #options: ArrangeOptions;
	drag = $state<Drag | null>(null);
	#carry = $state<{ id: string; columns: string[][] } | null>(null);
	/** For the live region. */
	message = $state('');
	/** A click that ends a drag opens nothing. */
	#dragged = false;

	constructor(options: ArrangeOptions) {
		this.#options = options;
	}

	get columns(): string[][] {
		return this.#carry?.columns ?? this.#options.columns();
	}

	get carried(): string | null {
		return this.#carry?.id ?? null;
	}

	get count(): number {
		return this.columns.length;
	}

	/** In `column`, which id the drop slot goes before (`''`: at the end); null: no slot there. */
	slotBefore(column: number): string | null {
		const drag = this.drag;
		if (!drag || drag.to.column !== column) return null;
		return this.columns[column]?.filter((id) => id !== drag.id)[drag.to.index] ?? '';
	}

	name(id: string): string {
		return this.#options.name(id);
	}

	canStep(id: string, direction: Direction): boolean {
		return step(this.columns, id, direction, this.#fits) !== null;
	}

	get #fits(): Fits {
		return this.#options.fits ?? fitsColumns;
	}

	/** One step, saved (the grip's menu). */
	move(id: string, direction: Direction): void {
		const to = step(this.columns, id, direction, this.#fits);
		if (!to) return;
		this.#options.save(moveTo(this.columns, id, to, this.#fits));
		this.message = this.#options.say('at', id, to);
		void this.#focus(id);
	}

	async #focus(id: string) {
		await tick();
		this.#options
			.root()
			?.querySelector<HTMLElement>(`[data-grip="${CSS.escape(id)}"]`)
			?.focus();
	}

	keydown(event: KeyboardEvent, id: string): void {
		const press = event.key === 'Enter' || event.key === ' ';
		const carry = this.#carry;
		if (!carry) {
			if (!press) return;
			event.preventDefault();
			this.#carry = { id, columns: this.columns.map((ids) => [...ids]) };
			this.message = this.#options.say('picked', id, placeOf(this.columns, id));
			return;
		}
		const direction = KEYS[event.key];
		if (direction) {
			event.preventDefault();
			const to = step(carry.columns, id, direction, this.#fits);
			if (!to) return;
			carry.columns = moveTo(carry.columns, id, to, this.#fits);
			this.message = this.#options.say('at', id, to);
			void this.#focus(id);
		} else if (press) {
			event.preventDefault();
			const columns = $state.snapshot(carry.columns);
			this.message = this.#options.say('dropped', id, placeOf(columns, id));
			this.#options.save(columns);
			this.#carry = null;
			void this.#focus(id);
		} else if (event.key === 'Escape') {
			event.preventDefault();
			this.cancel();
			void this.#focus(id);
		} else if (event.key === 'Tab') {
			this.cancel();
		}
	}

	cancel(): void {
		if (!this.#carry) return;
		this.message = this.#options.say('cancelled', this.#carry.id, null);
		this.#carry = null;
	}

	/** Focus left the grip: a carried block goes back, unless the move only re-drew it. */
	blur(id: string): void {
		setTimeout(() => {
			if (this.#carry?.id === id && document.activeElement?.getAttribute('data-grip') !== id) {
				this.cancel();
			}
		}, 100);
	}

	/** Whether the click that follows ends a drag. */
	clickEndsDrag(): boolean {
		const dragged = this.#dragged;
		this.#dragged = false;
		return dragged;
	}

	pointerdown(event: PointerEvent, id: string): void {
		if (event.button !== 0 || this.drag || this.#carry) return;
		const grip = event.currentTarget as HTMLElement;
		const unit = grip.closest<HTMLElement>('[data-unit]');
		const root = this.#options.root();
		if (!unit || !root) return;
		this.#dragged = false;
		const rect = unit.getBoundingClientRect();
		const grab = { x: event.clientX - rect.left, y: event.clientY - rect.top };
		const start = { x: event.clientX, y: event.clientY };
		const touch = event.pointerType === 'touch';
		let at = start;
		let frame = 0;
		let hold: ReturnType<typeof setTimeout> | undefined;
		// How far the page (or the sheet) could scroll when the block was lifted. The lifted block
		// can stick out below, and scrolling after it would never end.
		let scroller: Element | undefined;
		let room = 0;

		const follow = () => {
			const drag = this.drag;
			if (!drag) return;
			const base = root.getBoundingClientRect();
			drag.left = at.x - grab.x - base.left;
			drag.top = at.y - grab.y - base.top;
			const to = this.#placeAt(root, drag.id, at);
			if (to && (to.column !== drag.to.column || to.index !== drag.to.index)) drag.to = to;
		};
		const scroll = () => {
			if (scroller) {
				const dy =
					at.y < EDGE
						? -12
						: at.y > window.innerHeight - EDGE
							? Math.max(0, Math.min(12, room - scroller.scrollTop))
							: 0;
				if (dy) scroller.scrollBy(0, dy);
			}
			frame = requestAnimationFrame(scroll);
		};
		const lift = () => {
			const from = placeOf(this.columns, id);
			if (!from) return;
			const base = root.getBoundingClientRect();
			scroller = scrollerOf(root);
			room = scroller.scrollHeight - scroller.clientHeight;
			this.#dragged = true;
			this.drag = {
				id,
				to: from,
				left: rect.left - base.left,
				top: rect.top - base.top,
				width: rect.width,
				height: rect.height,
			};
			this.message = this.#options.say('picked', id, from);
			follow();
			frame = requestAnimationFrame(scroll);
		};
		const move = (e: PointerEvent) => {
			if (e.pointerId !== event.pointerId) return;
			at = { x: e.clientX, y: e.clientY };
			if (this.drag) return follow();
			const far = Math.hypot(at.x - start.x, at.y - start.y);
			if (touch && far > 10) end();
			else if (!touch && far > 4) lift();
		};
		const end = () => {
			clearTimeout(hold);
			cancelAnimationFrame(frame);
			window.removeEventListener('pointermove', move);
			window.removeEventListener('pointerup', up);
			window.removeEventListener('pointercancel', abort);
			window.removeEventListener('keydown', onEscape, true);
			window.removeEventListener('scroll', follow, true);
		};
		const up = (e: PointerEvent) => {
			if (e.pointerId !== event.pointerId) return;
			end();
			const drag = this.drag;
			if (!drag) return;
			const before = this.columns;
			const after = moveTo(before, drag.id, drag.to, this.#fits);
			const moved = JSON.stringify(after) !== JSON.stringify(before);
			this.message = this.#options.say('dropped', drag.id, placeOf(after, drag.id));
			this.drag = null;
			if (moved) this.#options.save(after);
		};
		const abort = () => {
			end();
			if (this.drag) this.message = this.#options.say('cancelled', this.drag.id, null);
			this.drag = null;
		};
		// Heard before anything under it: Escape puts the block back and closes nothing else.
		const onEscape = (e: KeyboardEvent) => {
			if (e.key !== 'Escape') return;
			if (this.drag) {
				e.preventDefault();
				e.stopPropagation();
			}
			abort();
		};
		window.addEventListener('pointermove', move);
		window.addEventListener('pointerup', up);
		window.addEventListener('pointercancel', abort);
		window.addEventListener('keydown', onEscape, true);
		// The page or the sheet can scroll under a still pointer (a wheel, the edge).
		window.addEventListener('scroll', follow, true);
		if (touch) hold = setTimeout(lift, HOLD_MS);
	}

	/** Where a block dropped here would go: the nearest column that takes it. */
	#placeAt(root: HTMLElement, id: string, at: { x: number; y: number }): Place | null {
		let best: { el: HTMLElement; column: number; distance: number } | null = null;
		for (const el of root.querySelectorAll<HTMLElement>('[data-drop-column]')) {
			const r = el.getBoundingClientRect();
			const distance = Math.hypot(
				Math.max(r.left - at.x, 0, at.x - r.right),
				Math.max(r.top - at.y, 0, at.y - r.bottom),
			);
			const column = Number(el.dataset.dropColumn);
			if (!best || distance < best.distance) best = { el, column, distance };
		}
		if (!best || !this.#fits(id, best.column)) return null;
		const rects = [...best.el.querySelectorAll<HTMLElement>('[data-unit]')]
			.filter((el) => el.dataset.unit !== id)
			.map((el) => el.getBoundingClientRect());
		// A column that is a band (blocks side by side) is read left to right.
		const band = rects.some((a) => rects.some((b) => b !== a && Math.abs(a.top - b.top) < 2));
		const index = rects.filter(
			(r) =>
				at.y > r.bottom ||
				(at.y >= r.top && (band ? at.x > r.left + r.width / 2 : at.y > r.top + r.height / 2)),
		).length;
		return { column: best.column, index };
	}
}
