/** How close to the window's edge the list may come, in px. */
const EDGE = 8;
const GAP = 6;
const MAX_HEIGHT = 320;
const MIN_WIDTH = 192;

export interface SelectPlaceInput {
	/** The field, in viewport px. */
	anchor: { left: number; right: number; top: number; bottom: number; width: number };
	/** What the list needs to show all of itself. */
	width: number;
	height: number;
	viewport: { width: number; height: number };
	rtl: boolean;
}

/**
 * Where a select's popover goes, as a style: under its field and at least as wide, above it when
 * there is more room there, kept inside the window, scrolling when it is still too tall.
 */
export function selectPlace({ anchor, width, height, viewport, rtl }: SelectPlaceInput): string {
	const wide = Math.min(Math.max(anchor.width, width, MIN_WIDTH), viewport.width - 2 * EDGE);
	const start = rtl ? anchor.right - wide : anchor.left;
	const left = Math.max(EDGE, Math.min(start, viewport.width - EDGE - wide));
	const below = viewport.height - anchor.bottom - GAP - EDGE;
	const above = anchor.top - GAP - EDGE;
	const up = below < Math.min(height, MAX_HEIGHT) && above > below;
	const room = Math.max(0, Math.min(up ? above : below, MAX_HEIGHT));
	const edge = up
		? `bottom:${Math.round(viewport.height - anchor.top + GAP)}px`
		: `top:${Math.round(anchor.bottom + GAP)}px`;
	return `left:${Math.round(left)}px;width:${Math.round(wide)}px;max-height:${Math.round(room)}px;${edge}`;
}
