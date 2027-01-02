/** Focus helpers shared by Menu, ActionSheet, Sheet and Dialog. */
export const FOCUSABLE =
	'a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function focusables(root: HTMLElement): HTMLElement[] {
	return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
		(el) => !el.hasAttribute('hidden') && el.getAttribute('aria-hidden') !== 'true',
	);
}

/** Moves focus to `[data-autofocus]`, else the first field, else the first focusable, else the root. */
export function focusFirst(root: HTMLElement): void {
	const wanted =
		root.querySelector<HTMLElement>('[data-autofocus]') ??
		root.querySelector<HTMLElement>('input:not([type=hidden]), select, textarea') ??
		focusables(root)[0];
	(wanted ?? root).focus();
}

/** Keeps Tab inside `root` (call from a keydown handler). Returns true when it handled the key. */
export function trapTab(root: HTMLElement, e: KeyboardEvent): boolean {
	if (e.key !== 'Tab') return false;
	const list = focusables(root);
	if (list.length === 0) {
		e.preventDefault();
		root.focus();
		return true;
	}
	const first = list[0] as HTMLElement;
	const last = list[list.length - 1] as HTMLElement;
	const active = document.activeElement;
	if (e.shiftKey && (active === first || active === root)) {
		e.preventDefault();
		last.focus();
		return true;
	}
	if (!e.shiftKey && active === last) {
		e.preventDefault();
		first.focus();
		return true;
	}
	if (!root.contains(active)) {
		e.preventDefault();
		first.focus();
		return true;
	}
	return false;
}

/** What a control is called, to find it again after it was taken out and drawn anew. */
function controlName(el: Element): string {
	return `${el.tagName}|${el.getAttribute('aria-label') ?? ''}|${el.textContent?.trim() ?? ''}`;
}

/**
 * Notes what has the focus and returns what gives it back: to that element, or, when the page
 * drew its button anew meanwhile (hidden while a panel was open), to the one of the same name.
 * `last` is what had it before, for a button that is already gone when this is called.
 */
export function rememberFocus(last?: Element | null): () => void {
	const active = document.activeElement;
	const opener = active && active !== document.body ? active : last;
	if (!(opener instanceof HTMLElement)) return () => {};
	const name = controlName(opener);
	return () => {
		if (opener.isConnected) {
			opener.focus();
			return;
		}
		// After the page has drawn itself again.
		setTimeout(() => {
			if (document.activeElement && document.activeElement !== document.body) return;
			const again = Array.from(document.querySelectorAll<HTMLElement>(opener.tagName)).find(
				(el) => controlName(el) === name,
			);
			again?.focus();
		});
	};
}
