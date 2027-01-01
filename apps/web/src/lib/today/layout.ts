/**
 * Where Today's blocks stand. A layout is what someone dragged: the three columns of a wide
 * screen and the order of a phone's one column, each kept by itself; without one the style's
 * own arrangement shows. Everything here is pure: ids in, ids out.
 */

export interface TodayLayout {
	columns?: string[][];
	phone?: string[];
}

export const COLUMNS = 3;
/** The day's column: the next thing and the people's day fit nowhere else. */
export const DAY_COLUMN = 1;
const DAY_ONLY: ReadonlySet<string> = new Set(['next', 'day']);

/** Whether a block may stand in a column. */
export type Fits = (id: string, column: number) => boolean;
export const fits: Fits = (id, column) => !DAY_ONLY.has(id) || column === DAY_COLUMN;

/** A block on screen now, in the style's order, with the column the style puts it in. */
export interface Unit {
	id: string;
	column: number;
}

/** Puts `id` into `list` after the last of `before` that is in it, else at the start. */
function insertAfter(list: string[], id: string, before: readonly string[]) {
	for (let i = before.length - 1; i >= 0; i--) {
		const at = list.indexOf(before[i] as string);
		if (at >= 0) {
			list.splice(at + 1, 0, id);
			return;
		}
	}
	list.unshift(id);
}

/**
 * The columns to draw: the stored ones for the blocks that are there, and a block they do not
 * place (new, just added back, or standing where it does not fit) in the style's column, after
 * the block the style has before it.
 */
export function resolveColumns(
	stored: readonly (readonly string[])[] | undefined,
	units: readonly Unit[],
): string[][] {
	const present = new Set(units.map((u) => u.id));
	const placed = new Set<string>();
	const columns = Array.from({ length: COLUMNS }, (_, column) =>
		(stored?.[column] ?? []).filter((id) => {
			if (!present.has(id) || placed.has(id) || !fits(id, column)) return false;
			placed.add(id);
			return true;
		}),
	);
	const seen: string[][] = Array.from({ length: COLUMNS }, () => []);
	for (const unit of units) {
		const column = columns[unit.column] as string[];
		const earlier = seen[unit.column] as string[];
		if (!placed.has(unit.id)) {
			if (stored) insertAfter(column, unit.id, earlier);
			else column.push(unit.id);
			placed.add(unit.id);
		}
		earlier.push(unit.id);
	}
	return columns;
}

/** The one column of a phone: the stored order, new blocks after the one before them. */
export function resolveList(
	stored: readonly string[] | undefined,
	ids: readonly string[],
): string[] {
	if (!stored) return [...ids];
	const present = new Set(ids);
	const list = [...new Set(stored.filter((id) => present.has(id)))];
	for (const [i, id] of ids.entries()) {
		if (!list.includes(id)) insertAfter(list, id, ids.slice(0, i));
	}
	return list;
}

/**
 * What to keep after a move: what is on screen as it now stands, with the blocks that are not
 * on screen (hidden, of an extension that is off) still after whatever they were after, so one
 * that comes back finds its place.
 */
export function keepAbsent(stored: readonly string[] | undefined, shown: readonly string[]) {
	const out = [...shown];
	const old = stored ?? [];
	for (const [i, id] of old.entries()) {
		if (!out.includes(id)) insertAfter(out, id, old.slice(0, i));
	}
	return out;
}

/** The columns to keep: `keepAbsent` column by column, each block once. */
export function keepColumns(
	stored: readonly (readonly string[])[] | undefined,
	shown: readonly (readonly string[])[],
): string[][] {
	const onScreen = new Set(shown.flat());
	return shown.map((column, i) =>
		keepAbsent(stored?.[i], column).filter((id) => column.includes(id) || !onScreen.has(id)),
	);
}

export interface Place {
	column: number;
	index: number;
}

export function placeOf(columns: readonly (readonly string[])[], id: string): Place | null {
	for (const [column, ids] of columns.entries()) {
		const index = ids.indexOf(id);
		if (index >= 0) return { column, index };
	}
	return null;
}

/** The columns with `id` at `to`; `to.index` counts the column without it. Unchanged if it does
 * not fit there. */
export function moveTo(
	columns: readonly (readonly string[])[],
	id: string,
	to: Place,
	allowed: Fits = fits,
): string[][] {
	const out = columns.map((ids) => [...ids]);
	const target = out[to.column];
	if (!target || !allowed(id, to.column)) return out;
	for (const ids of out) {
		const at = ids.indexOf(id);
		if (at >= 0) ids.splice(at, 1);
	}
	target.splice(Math.max(0, Math.min(to.index, target.length)), 0, id);
	return out;
}

export type Direction = 'up' | 'down' | 'left' | 'right';

/** Where one step takes a block, or null when it cannot go that way. */
export function step(
	columns: readonly (readonly string[])[],
	id: string,
	direction: Direction,
	allowed: Fits = fits,
): Place | null {
	const at = placeOf(columns, id);
	if (!at) return null;
	if (direction === 'up' || direction === 'down') {
		const index = at.index + (direction === 'up' ? -1 : 1);
		const length = columns[at.column]?.length ?? 0;
		return index < 0 || index >= length ? null : { column: at.column, index };
	}
	const column = at.column + (direction === 'left' ? -1 : 1);
	const target = columns[column];
	if (!target || !allowed(id, column)) return null;
	return { column, index: Math.min(at.index, target.length) };
}
