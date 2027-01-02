import { describe, expect, it } from 'vitest';
import { menuDrop, menuNudge } from '../src/famos/menu-place.ts';

const button = (top: number) => ({ top, bottom: top + 40 });

describe('menuDrop', () => {
	it('opens under its button while it fits there', () => {
		expect(menuDrop({ anchor: button(100), height: 200, viewport: 900 }).up).toBe(false);
	});

	it('opens upwards near the bottom of the window', () => {
		expect(menuDrop({ anchor: button(815), height: 100, viewport: 900 })).toEqual({
			up: true,
			room: 801,
		});
	});

	it('takes the roomier side when neither holds it, and says how much that holds', () => {
		expect(menuDrop({ anchor: button(100), height: 500, viewport: 300 })).toEqual({
			up: false,
			room: 146,
		});
		expect(menuDrop({ anchor: button(200), height: 500, viewport: 300 })).toEqual({
			up: true,
			room: 186,
		});
	});
});

describe('menuNudge', () => {
	it('leaves a box that is inside the window where it is', () => {
		expect(menuNudge({ left: 20, right: 300 }, 390)).toBe(0);
	});

	it('moves a box back in from either side', () => {
		expect(menuNudge({ left: -15, right: 273 }, 390)).toBe(23);
		expect(menuNudge({ left: 200, right: 488 }, 390)).toBe(-106);
	});

	it('starts a box wider than the window at its left edge', () => {
		expect(menuNudge({ left: -50, right: 450 }, 390)).toBe(58);
	});
});
