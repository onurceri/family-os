import { afterEach, describe, expect, it } from 'vitest';
import { overDialog } from '../src/famos/toast-host.js';

afterEach(() => {
	document.body.innerHTML = '';
});

function notice() {
	const home = document.createElement('div');
	const node = document.createElement('div');
	home.append(node);
	document.body.append(home);
	return { home, node };
}

describe('toast over a dialog', () => {
	it('moves into an open dialog and back when it closes', () => {
		const dialog = document.createElement('dialog');
		dialog.setAttribute('data-toast-host', '');
		dialog.setAttribute('open', '');
		document.body.append(dialog);
		const { home, node } = notice();
		const action = overDialog(node);
		expect(node.parentElement).toBe(dialog);
		dialog.dispatchEvent(new Event('close'));
		expect(node.parentElement).toBe(home);
		action?.destroy();
		expect(node.isConnected).toBe(false);
	});

	it('stays put without one, and never enters the sleep cover', () => {
		const cover = document.createElement('dialog');
		cover.setAttribute('open', '');
		document.body.append(cover);
		const { home, node } = notice();
		expect(overDialog(node)).toBeUndefined();
		expect(node.parentElement).toBe(home);
	});
});
