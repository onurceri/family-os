/**
 * Where the board's papers lie. The notes are dealt into columns in turn (the first to the first
 * column, the next to the second, and so on), each column packing its own tightly. So the board
 * reads left to right, and a note's column and row follow from its place in the order alone:
 * what is shown while a note is dragged is what the board looks like after the drop.
 */

/** A paper's place on the board, from the board's top left corner. */
export type Box = { left: number; top: number; width: number; height: number };

/**
 * The board's width in pixels of the usual 16 px text: with larger text the same board holds
 * less, so its columns are counted in text size, not in screen pixels.
 */
export const textWidth = (width: number, rootFontSize: number): number =>
	(width * 16) / (rootFontSize || 16);

/** How many columns a board of this width (`textWidth`) has. */
export const columnsFor = (width: number): number =>
	width < 260 ? 1 : width < 560 ? 2 : width < 820 ? 3 : width < 1080 ? 4 : 5;

const columnWidth = (columns: number, width: number, gap: number): number =>
	Math.max(0, (width - gap * (columns - 1)) / columns);

/**
 * The boxes of the papers in order, and the board's height. A `full` paper (the one being written
 * on a phone) takes the whole width, below what is above it, and is not dealt a column.
 */
export function layout(
	papers: readonly { height: number; full?: boolean }[],
	columns: number,
	width: number,
	gap: number,
): { boxes: Box[]; height: number } {
	const each = columnWidth(columns, width, gap);
	const bottoms = new Array<number>(columns).fill(0);
	let dealt = 0;
	const boxes = papers.map(({ height, full }) => {
		if (full) {
			const top = Math.max(...bottoms);
			bottoms.fill(top + height + gap);
			return { left: 0, top, width, height };
		}
		const column = dealt++ % columns;
		const top = bottoms[column] ?? 0;
		bottoms[column] = top + height + gap;
		return { left: column * (each + gap), top, width: each, height };
	});
	return { boxes, height: Math.max(0, Math.max(...bottoms) - gap) };
}

/**
 * The place in the order that is under the pointer: the column it is in (or the nearest), and in
 * it the first paper that reaches below the pointer; below the last, one more. `boxes` are the
 * papers that were dealt a column, in order.
 */
export function slotAt(
	boxes: readonly Box[],
	columns: number,
	width: number,
	gap: number,
	x: number,
	y: number,
): number {
	const step = columnWidth(columns, width, gap) + gap;
	const column =
		step > 0 ? Math.min(columns - 1, Math.max(0, Math.floor((x + gap / 2) / step))) : 0;
	let row = 0;
	for (let i = column; i < boxes.length; i += columns, row++) {
		const box = boxes[i] as Box;
		if (y < box.top + box.height + gap / 2) break;
	}
	return row * columns + column;
}
