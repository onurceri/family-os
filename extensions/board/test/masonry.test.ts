import { describe, expect, it } from 'vitest';
import { columnsFor, layout, slotAt, textWidth } from '../src/web/masonry.ts';

const paper = (height: number) => ({ height });

describe('columnsFor', () => {
	it('gives two columns on a phone and up to five on a wide board', () => {
		expect([360, 600, 900, 1200].map(columnsFor)).toEqual([2, 3, 4, 5]);
	});

	it('gives fewer, wider columns when the text is larger', () => {
		const at = (width: number, font: number) => columnsFor(textWidth(width, font));
		expect([at(1128, 16), at(1128, 20), at(750, 32), at(358, 16), at(358, 32)]).toEqual([
			5, 4, 2, 2, 1,
		]);
	});

	it('gives a phone at the largest text one column, so words stay whole', () => {
		expect(columnsFor(textWidth(358, 20))).toBe(1);
		expect(columnsFor(textWidth(358, 18))).toBe(2);
	});
});

describe('layout', () => {
	it('deals the papers to the columns in turn and packs each column', () => {
		const { boxes, height } = layout([paper(100), paper(40), paper(50), paper(60)], 2, 210, 10);
		expect(boxes.map(({ left, top }) => [left, top])).toEqual([
			[0, 0],
			[110, 0],
			[0, 110],
			[110, 50],
		]);
		expect(boxes[0]?.width).toBe(100);
		expect(height).toBe(160);
	});

	it('lays a full paper across, and the next ones below it', () => {
		const { boxes } = layout([{ height: 80, full: true }, paper(40), paper(30)], 2, 210, 10);
		expect(boxes).toEqual([
			{ left: 0, top: 0, width: 210, height: 80 },
			{ left: 0, top: 90, width: 100, height: 40 },
			{ left: 110, top: 90, width: 100, height: 30 },
		]);
	});

	it('is empty without papers', () => {
		expect(layout([], 3, 300, 10)).toEqual({ boxes: [], height: 0 });
	});
});

describe('slotAt', () => {
	const { boxes } = layout([paper(100), paper(40), paper(50), paper(60)], 2, 210, 10);
	const at = (x: number, y: number) => slotAt(boxes, 2, 210, 10, x, y);

	it('finds the place under the pointer', () => {
		expect(at(50, 20)).toBe(0);
		expect(at(160, 20)).toBe(1);
		expect(at(50, 140)).toBe(2);
		expect(at(160, 80)).toBe(3);
	});

	it('gives one more below a column, and the nearest column beside the board', () => {
		expect(at(50, 900)).toBe(4);
		expect(at(160, 900)).toBe(5);
		expect(at(-40, 20)).toBe(0);
		expect(at(900, 20)).toBe(1);
	});
});
