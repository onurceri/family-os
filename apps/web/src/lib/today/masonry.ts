/** The room between two blocks stacked in one column, in px. */
const GAP = 26;

/**
 * Tells each child of a grid how tall it is (`--span`, in px with the gap below it), so that a
 * grid of 1 px rows can stack the blocks column by column: each goes into the first column with
 * room, with no cells of one height across the columns. The stylesheet decides where this applies.
 */
export function masonry(node: HTMLElement) {
	const sizes = new ResizeObserver((entries) => {
		for (const { target, borderBoxSize } of entries) {
			const height = Math.ceil(borderBoxSize[0]?.blockSize ?? 0);
			(target as HTMLElement).style.setProperty('--span', String(height + GAP));
		}
	});
	const watch = () => {
		for (const child of node.children) sizes.observe(child);
	};
	const children = new MutationObserver(watch);
	children.observe(node, { childList: true });
	watch();
	return {
		destroy() {
			sizes.disconnect();
			children.disconnect();
		},
	};
}
