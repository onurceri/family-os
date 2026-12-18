import { describe, expect, it } from 'vitest';
import {
	appliesAtOnce,
	areaCount,
	cleanGrants,
	daysFor,
	type GrantArea,
	type GrantThing,
	grantEntries,
	grantsHighRisk,
	levelOf,
	levelsFor,
	needsConfirm,
	opensSomething,
	presetFor,
	readOnlyAreas,
	scopeOf,
	summaryOf,
	withoutShortLived,
} from './agent-grants.js';

const thing = (over: Partial<GrantThing> = {}): GrantThing => ({
	id: 'lists.tasks',
	label: 'lists:agent_thing_tasks',
	what: null,
	risk: null,
	removes: false,
	part: false,
	always: false,
	reads: ['lists:agent_read_tasks'],
	changes: [
		{ title: 'lists:draft_title_add_task', direct: true },
		{ title: 'lists:draft_title_reopen_task', direct: false },
	],
	...over,
});
const area = (over: Partial<GrantArea> = {}): GrantArea => ({
	id: 'lists',
	group: null,
	admin: false,
	aiAccess: 'any',
	things: [
		thing(),
		thing({
			id: 'lists.remove',
			risk: 'high',
			removes: true,
			reads: [],
			changes: [{ title: 'lists:draft_title_archive_list', direct: false }],
		}),
	],
	...over,
});
const lists = area();
const alarm = thing({
	id: 'homeassistant.alarmArm',
	risk: 'high',
	part: true,
	reads: [],
	changes: [{ title: 'homeassistant:draft_title_arm_alarm', direct: true }],
});
const home = area({
	id: 'homeassistant',
	things: [
		thing({
			id: 'homeassistant.light',
			part: true,
			reads: [],
			changes: [{ title: 'x', direct: true }],
		}),
		alarm,
	],
});
const family = area({
	id: 'core',
	group: 'family',
	admin: true,
	things: [thing({ id: 'core.family', risk: 'high', reads: [] })],
});

describe('agent grants', () => {
	it('leaves out what an app signing in may not hold, its access lasting longer', () => {
		const shown = withoutShortLived([home, lists]);
		expect(shown[0]?.things.map((th) => th.id)).toEqual(['homeassistant.light']);
		expect(shown[1]?.things).toHaveLength(2);
	});

	it('offer a thing what it has: seeing, suggesting, and at once only for changes that allow it', () => {
		expect(levelsFor(thing(), lists)).toEqual(['off', 'read', 'propose', 'direct']);
		expect(levelsFor(thing({ reads: [] }), lists)).toEqual(['off', 'propose', 'direct']);
		expect(levelsFor(thing({ changes: [] }), lists)).toEqual(['off', 'read']);
		expect(levelsFor(thing({ changes: [{ title: 'x', direct: false }] }), lists)).toEqual([
			'off',
			'read',
			'propose',
		]);
		expect(levelsFor(thing(), area({ aiAccess: 'off' }))).toEqual(['off']);
	});

	it('let a high-risk thing only suggest, but a high-risk part of the home act at once', () => {
		expect(levelsFor(family.things[0] as GrantThing, family)).toEqual(['off', 'propose']);
		expect(levelsFor(alarm, home)).toEqual(['off', 'propose', 'direct']);
	});

	it('read a level the thing cannot have as off', () => {
		const t = thing({ changes: [] });
		expect(levelOf({ 'lists.tasks': 'direct' }, t, lists)).toBe('off');
		expect(levelOf({ 'lists.tasks': 'read' }, t, lists)).toBe('read');
	});

	it('ask to confirm only when a risky thing or deleting starts to change things', () => {
		const removes = lists.things[1] as GrantThing;
		expect(needsConfirm(removes, 'off', 'propose')).toBe(true);
		expect(needsConfirm(alarm, 'propose', 'direct')).toBe(false);
		expect(needsConfirm(alarm, 'off', 'direct')).toBe(true);
		expect(needsConfirm(thing(), 'off', 'direct')).toBe(false);
	});

	it('say which changes apply at once at a level', () => {
		expect(appliesAtOnce('direct', { direct: true })).toBe(true);
		expect(appliesAtOnce('direct', { direct: false })).toBe(false);
		expect(appliesAtOnce('propose', { direct: true })).toBe(false);
	});

	it('count an area’s choices and mark a risky one', () => {
		expect(areaCount({}, lists)).toEqual({ on: 0, total: 2, risky: false });
		expect(areaCount({ 'lists.tasks': 'read' }, lists)).toEqual({ on: 1, total: 2, risky: false });
		expect(areaCount({ 'lists.remove': 'propose' }, lists)).toMatchObject({ on: 1, risky: true });
	});

	it('start an app with every everyday thing as far as its scope goes, never a risky one', () => {
		const all = [lists, home, family];
		expect(presetFor(all, 'read_write')).toEqual({ 'lists.tasks': 'propose' });
		expect(presetFor(all, 'read')).toEqual({ 'lists.tasks': 'read' });
		const readOnly = readOnlyAreas(all);
		expect(readOnly.map((a) => a.id)).toEqual(['lists']);
		expect(readOnly[0]?.things.map((t) => t.id)).toEqual(['lists.tasks']);
		expect(levelsFor(readOnly[0]?.things[0] as GrantThing, lists)).toEqual(['off', 'read']);
	});

	it('keep only what is on, and change things only when something may', () => {
		const grants = { 'lists.tasks': 'read', 'lists.shopping': 'off' } as const;
		expect(cleanGrants(grants)).toEqual({ 'lists.tasks': 'read' });
		expect(scopeOf(grants)).toBe('read');
		expect(scopeOf({ 'lists.tasks': 'propose' })).toBe('read_write');
		expect(opensSomething({ 'lists.tasks': 'off' })).toBe(false);
		expect(opensSomething({ 'lists.tasks': 'read' })).toBe(true);
	});

	it('keep a key that may arm the alarm short-lived, and no other', () => {
		const options = [7, 30, 90, 365];
		expect(grantsHighRisk({ 'homeassistant.alarmArm': 'propose' }, [home])).toBe(true);
		expect(grantsHighRisk({ 'homeassistant.light': 'direct' }, [home])).toBe(false);
		expect(grantsHighRisk({ 'core.family': 'propose' }, [family])).toBe(false);
		expect(daysFor(options, { 'homeassistant.alarmArm': 'direct' }, [home])).toEqual([7, 30]);
		expect(daysFor(options, { 'core.family': 'propose' }, [family])).toEqual(options);
	});

	it('sum up what is on, the most it may do first', () => {
		const grants = { 'lists.tasks': 'read', 'homeassistant.light': 'direct' } as const;
		expect(summaryOf(grants, [lists, home]).map((e) => [e.thing.id, e.level])).toEqual([
			['lists.tasks', 'read'],
			['homeassistant.light', 'direct'],
		]);
		expect(grantEntries(grants).map((e) => e.key)).toEqual(['homeassistant.light', 'lists.tasks']);
	});
});
