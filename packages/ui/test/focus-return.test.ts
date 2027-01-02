import { afterEach, describe, expect, it, vi } from 'vitest';
import { rememberFocus } from '../src/famos/focus.ts';

afterEach(() => {
	document.body.innerHTML = '';
	vi.useRealTimers();
});

const add = (html: string) => {
	document.body.innerHTML = html;
	return document.querySelector('button') as HTMLButtonElement;
};

describe('rememberFocus', () => {
	it('gives the focus back to what had it', () => {
		const opener = add('<button>Add</button><input />');
		opener.focus();
		const restore = rememberFocus();
		document.querySelector('input')?.focus();
		restore();
		expect(document.activeElement).toBe(opener);
	});

	it('finds the button again when the page drew it anew', () => {
		vi.useFakeTimers();
		const gone = add('<button>Add a chore</button>');
		document.body.innerHTML = '';
		// Already off the page when the panel opens: what had the focus last stands in.
		const restore = rememberFocus(gone);
		restore();
		const again = add('<button>Add a chore</button>');
		vi.runAllTimers();
		expect(document.activeElement).toBe(again);
	});
});
