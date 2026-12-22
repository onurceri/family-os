/**
 * A modal `<dialog>` lies over the whole page whatever the z-index, and makes everything outside it
 * inert: a notice raised while one is open moves into it, and back when it closes. Only dialogs
 * that ask for it (`data-toast-host`), never the sleep cover.
 */
export function overDialog(node: HTMLElement): { destroy(): void } | undefined {
	const dialog = Array.from(
		node.ownerDocument.querySelectorAll<HTMLElement>('dialog[data-toast-host][open]'),
	).at(-1);
	const home = node.parentElement;
	if (!dialog || !home) return;
	const back = () => home.append(node);
	dialog.append(node);
	dialog.addEventListener('close', back, { once: true });
	return {
		destroy() {
			dialog.removeEventListener('close', back);
			node.remove();
		},
	};
}
