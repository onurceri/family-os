import type { Actor, AnyActionDefinition } from '@famos/sdk';
import { describe, expect, it } from 'vitest';
import {
	appliesDirectly,
	grantRefusal,
	grantsOf,
	grantsProblem,
	levelFor,
	offeredTo,
} from '../src/agent-grants.ts';
import { storedGrants } from '../src/api-tokens.ts';

const action = (over: Partial<AnyActionDefinition> & { id: string }) =>
	({ readOnly: false, ...over }) as AnyActionDefinition;
const agent = (grants: Record<string, string>): Actor =>
	({ kind: 'ai', mode: 'agent', source: 'mcp', grants }) as Actor;

describe('agent key grants', () => {
	it('reads a key made before keys chose areas as every whole area at its scope', () => {
		expect(grantsOf(null, 'read')).toEqual({ '*': 'read' });
		expect(grantsOf(null, 'read_write')).toEqual({ '*': 'propose' });
		expect(grantsOf({ lists: 'direct' }, 'read_write')).toEqual({ lists: 'direct' });
	});

	it('grants a part of an area only by name', () => {
		expect(levelFor({ '*': 'propose' }, 'lists')).toBe('propose');
		expect(levelFor({ '*': 'propose', homeassistant: 'direct' }, 'homeassistant.light', true)).toBe(
			'off',
		);
		// An everyday thing goes with its area when the key does not name it.
		expect(levelFor({ calendar: 'propose' }, 'calendar.events')).toBe('propose');
		expect(levelFor({ calendar: 'propose', 'calendar.events': 'off' }, 'calendar.events')).toBe(
			'off',
		);
		expect(levelFor({ 'homeassistant.light': 'direct' }, 'homeassistant.light')).toBe('direct');
	});

	it('refuses an area that is off, and a change where the key only reads', () => {
		const add = action({ id: 'lists.addShoppingItems', ai: { description: 'x' } });
		const read = action({ id: 'lists.listShopping', readOnly: true, ai: { description: 'x' } });
		expect(grantRefusal(add, agent({ calendar: 'propose' }))).toBe('area');
		expect(grantRefusal(add, agent({ lists: 'read' }))).toBe('ai');
		expect(grantRefusal(read, agent({ lists: 'read' }))).toBeNull();
		expect(grantRefusal(add, agent({ lists: 'propose' }))).toBeNull();
		// Core's own reads go with every key.
		expect(grantRefusal(action({ id: 'core.today', readOnly: true }), agent({}))).toBeNull();
		// A read of one's own settings goes with that thing, not with every key.
		const appearance = action({
			id: 'core.myAppearance',
			readOnly: true,
			ai: { description: 'x', thing: 'core.mySettings' },
		});
		expect(grantRefusal(appearance, agent({}))).toBe('area');
		expect(grantRefusal(appearance, agent({ 'core.mySettings': 'read' }))).toBeNull();
	});

	it('applies at once only where the key says so and the action allows it', () => {
		const direct = action({ id: 'core.setMyTheme', ai: { description: 'x', direct: true } });
		const plain = action({ id: 'lists.addShoppingItems', ai: { description: 'x' } });
		expect(appliesDirectly(direct, agent({ core: 'direct' }))).toBe(true);
		expect(appliesDirectly(direct, agent({ core: 'propose' }))).toBe(false);
		expect(appliesDirectly(plain, agent({ lists: 'direct' }))).toBe(false);
	});

	it('never offers what no agent may do, and offers a part-by-part area when one part is open', () => {
		const never = action({ id: 'lists.clearBought', agent: { never: 'no' } });
		expect(offeredTo(never, agent({ lists: 'direct' }))).toBe(false);
		const part = action({
			id: 'homeassistant.switch',
			ai: { description: 'x', grant: async () => null },
		});
		expect(offeredTo(part, agent({ homeassistant: 'direct' }))).toBe(false);
		expect(offeredTo(part, agent({ 'homeassistant.light': 'propose' }))).toBe(true);
	});

	it('refuses a key that grants every area at once, changes on a read key, or the alarm for long', () => {
		const high = new Set(['homeassistant.alarmArm']);
		expect(grantsProblem({ '*': 'read' }, 'read', high, 90)).not.toBeNull();
		expect(grantsProblem({ lists: 'propose' }, 'read', high, 90)).not.toBeNull();
		expect(
			grantsProblem({ 'homeassistant.alarmArm': 'direct' }, 'read_write', high, 90),
		).not.toBeNull();
		expect(
			grantsProblem({ 'homeassistant.alarmArm': 'direct' }, 'read_write', high, 30),
		).toBeNull();
		expect(grantsProblem({ lists: 'direct' }, 'read_write', high, 365)).toBeNull();
	});
});

describe('stored grants', () => {
	it('opens nothing when they are there but cannot be read, and keeps an old key to its scope', () => {
		expect(storedGrants(null)).toBeNull();
		expect(storedGrants('{"lists":"read"}')).toEqual({ lists: 'read' });
		expect(storedGrants('not json')).toEqual({});
		expect(storedGrants('{"lists":"everything"}')).toEqual({});
		expect(grantsOf(storedGrants('not json'), 'read_write')).toEqual({});
	});
});
