import { describe, expect, it } from 'vitest';
import {
	cleanGrants,
	daysFor,
	type GrantArea,
	grantEntries,
	grantsHighRisk,
	levelsFor,
	opensSomething,
	readEverything,
	scopeOf,
} from './agent-grants.js';

const area = (over: Partial<GrantArea> = {}): GrantArea => ({
	id: 'lists',
	reads: true,
	changes: true,
	direct: false,
	aiAccess: 'any',
	parts: [],
	...over,
});
const home = area({
	id: 'homeassistant',
	changes: true,
	direct: true,
	parts: [
		{ id: 'homeassistant.light', label: 'x', risk: null },
		{ id: 'homeassistant.alarmArm', label: 'y', risk: 'high' },
	],
});

describe('agent key grants', () => {
	it('offers only the levels an area can go to', () => {
		expect(levelsFor(area())).toEqual(['off', 'read', 'propose']);
		expect(levelsFor(area({ direct: true }))).toEqual(['off', 'read', 'propose', 'direct']);
		expect(levelsFor(area({ changes: false }))).toEqual(['off', 'read']);
		expect(levelsFor(area({ changes: false, direct: true }))).toEqual(['off', 'read']);
		expect(levelsFor(area({ aiAccess: 'off' }))).toEqual(['off']);
	});

	it('keeps only what is open, and makes a key that changes nothing read-only', () => {
		expect(cleanGrants({ lists: 'read', calendar: 'off' })).toEqual({ lists: 'read' });
		expect(scopeOf({ lists: 'read' })).toBe('read');
		expect(scopeOf({ lists: 'read', 'homeassistant.light': 'direct' })).toBe('read_write');
		expect(opensSomething({ lists: 'off' })).toBe(false);
	});

	it('lets a key that may arm the alarm last at most 30 days', () => {
		const options = [30, 90, 180, 365];
		expect(daysFor(options, { 'homeassistant.light': 'direct' }, [home])).toEqual(options);
		expect(grantsHighRisk({ 'homeassistant.alarmArm': 'propose' }, [home])).toBe(true);
		expect(daysFor(options, { 'homeassistant.alarmArm': 'direct' }, [home])).toEqual([30]);
	});
});

describe('readEverything', () => {
	it('lets every open area read and keeps what was opened further', () => {
		const closed = area({ id: 'records', aiAccess: 'off' });
		const next = readEverything({ lists: 'direct' }, [area(), area({ id: 'calendar' }), closed]);
		expect(next).toEqual({ lists: 'direct', calendar: 'read' });
	});
});

describe('grantEntries', () => {
	it('puts areas first, the most they may do first, and leaves out what is off', () => {
		expect(
			grantEntries({
				lists: 'read',
				'homeassistant.light': 'direct',
				calendar: 'propose',
				vehicles: 'off',
			}),
		).toEqual([
			{ key: 'calendar', level: 'propose', part: false },
			{ key: 'lists', level: 'read', part: false },
			{ key: 'homeassistant.light', level: 'direct', part: true },
		]);
	});
});
