import { describe, expect, it } from 'vitest';
import { keepAbsent, keepColumns, moveTo, resolveColumns, resolveList, step } from './layout.js';

const units = [
	{ id: 'clock', column: 0 },
	{ id: 'weather', column: 0 },
	{ id: 'next', column: 1 },
	{ id: 'day', column: 1 },
	{ id: 'needs', column: 2 },
	{ id: 'chores', column: 2 },
];

describe('resolving a layout', () => {
	it("is the style's own without one", () => {
		expect(resolveColumns(undefined, units)).toEqual([
			['clock', 'weather'],
			['next', 'day'],
			['needs', 'chores'],
		]);
	});

	it('follows the stored columns and places what they do not know', () => {
		const stored = [['weather'], ['day', 'chores', 'next'], ['clock', 'garden']];
		expect(resolveColumns(stored, [...units, { id: 'meals', column: 2 }])).toEqual([
			['weather'],
			['day', 'chores', 'next'],
			// `needs` is new to it: first of the style's column; `meals` after `chores`' place.
			['needs', 'meals', 'clock'],
		]);
	});

	it("keeps the next thing and the day in the day's column", () => {
		expect(resolveColumns([['day', 'next'], [], []], units)[1]).toEqual(['next', 'day']);
	});

	it("orders a phone's column and puts a new block after the one before it", () => {
		expect(resolveList(undefined, ['a', 'b'])).toEqual(['a', 'b']);
		expect(resolveList(['c', 'x', 'a'], ['a', 'b', 'c'])).toEqual(['c', 'a', 'b']);
	});
});

describe('keeping a layout', () => {
	it('keeps the place of a block that is not on screen', () => {
		expect(keepAbsent(['a', 'photo', 'b'], ['b', 'a'])).toEqual(['b', 'a', 'photo']);
		expect(keepAbsent(['photo', 'a'], ['a'])).toEqual(['photo', 'a']);
		expect(keepColumns([['a', 'photo'], ['b'], []], [['a'], [], ['b']])).toEqual([
			['a', 'photo'],
			[],
			['b'],
		]);
	});
});

describe('moving', () => {
	const columns = resolveColumns(undefined, units);

	it('moves within and between columns, but not the day out of its own', () => {
		expect(moveTo(columns, 'chores', { column: 0, index: 1 })[0]).toEqual([
			'clock',
			'chores',
			'weather',
		]);
		expect(moveTo(columns, 'day', { column: 0, index: 0 })).toEqual(columns);
	});

	it('steps with the arrows and stops at the edges', () => {
		expect(step(columns, 'weather', 'up')).toEqual({ column: 0, index: 0 });
		expect(step(columns, 'clock', 'up')).toBeNull();
		expect(step(columns, 'clock', 'left')).toBeNull();
		expect(step(columns, 'weather', 'right')).toEqual({ column: 1, index: 1 });
		expect(step(columns, 'day', 'right')).toBeNull();
	});
});
