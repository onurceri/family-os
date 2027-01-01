import { describe, expect, it } from 'vitest';
import { selectPlace } from '../src/famos/select-place.ts';

const viewport = { width: 1000, height: 800 };
const anchor = (left: number, top: number, width = 200) => ({
	left,
	right: left + width,
	top,
	bottom: top + 40,
	width,
});
const place = (at: ReturnType<typeof anchor>, height = 200, rtl = false) =>
	selectPlace({ anchor: at, width: 100, height, viewport, rtl });

describe('selectPlace', () => {
	it('opens under its field, as wide as it', () => {
		expect(place(anchor(100, 100))).toBe('left:100px;width:200px;max-height:320px;top:146px');
	});

	it('opens upwards near the bottom of the window', () => {
		expect(place(anchor(100, 700))).toBe('left:100px;width:200px;max-height:320px;bottom:106px');
	});

	it('stays inside the window at its sides, and is never too narrow to read', () => {
		expect(place(anchor(900, 100, 80))).toContain('left:800px;width:192px');
	});

	it('lines up with the field’s right edge from right to left', () => {
		expect(place(anchor(500, 100, 100), 200, true)).toContain('left:408px;width:192px');
	});

	it('is only as tall as the room there is', () => {
		const short = { width: 1000, height: 300 };
		expect(
			selectPlace({ anchor: anchor(0, 100), width: 100, height: 500, viewport: short, rtl: false }),
		).toContain('max-height:146px;top:146px');
	});
});
