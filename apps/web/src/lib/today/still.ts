/**
 * While a block is being arranged, what is in it can be neither pressed nor focused: everything
 * but its tools (`data-tools`) is `inert`, also what loads later.
 */
export function still(node: HTMLElement, on: boolean) {
	let observer: MutationObserver | undefined;
	const apply = (inert: boolean) => {
		for (const child of node.children) {
			if (!child.hasAttribute('data-tools')) child.toggleAttribute('inert', inert);
		}
	};
	const update = (next: boolean) => {
		observer?.disconnect();
		observer = undefined;
		apply(next);
		if (!next) return;
		observer = new MutationObserver(() => apply(true));
		observer.observe(node, { childList: true });
	};
	if (on) update(true);
	return { update, destroy: () => observer?.disconnect() };
}
