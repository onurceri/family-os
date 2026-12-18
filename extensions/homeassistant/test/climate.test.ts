import type { Actor } from '@famos/sdk';
import { createTestKernel, type TestKernel } from '@famos/testing';
import { sql } from 'kysely';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Item, Values } from '../src/contract/index.ts';
import homeassistant from '../src/server/index.ts';
import { connectHomeAssistant } from './connect.ts';

const BASE = 'http://192.168.1.20:8123';
const TOKEN = 'eyJhbGciOiJIUzI1NiJ9.sentinel-payload.sentinel-signature';

let k: TestKernel;
let admin: Actor & { kind: 'member' };

beforeEach(async () => {
	k = await createTestKernel({ extensions: [homeassistant] });
	admin = (await k.member('admin', 'Deniz')).actor;
	await connectHomeAssistant(k, admin, BASE, TOKEN);
	await k.worker.drain();
});
afterEach(() => k.close());

const THERMOSTAT = {
	friendly_name: 'Living room',
	current_temperature: 20.5,
	temperature: 21,
	min_temp: 7,
	max_temp: 30,
	target_temp_step: 0.5,
	hvac_modes: ['off', 'heat', 'auto'],
	hvac_action: 'heating',
	preset_modes: ['none', 'eco', 'away'],
	preset_mode: 'none',
};
const serveState = (attributes: Record<string, unknown>, state = 'heat') =>
	k.http.serve(`${BASE}/api/states/climate.living_room`, {
		text: JSON.stringify({ entity_id: 'climate.living_room', state, attributes }),
	});
async function thermostat(range?: { low: number; high: number } | null): Promise<Item> {
	const added = await k.runner.invoke<Item>(
		'homeassistant.addItem',
		{ entityId: 'climate.living_room', label: 'Living room' },
		admin,
	);
	if (added.status !== 'applied') throw new Error('expected applied');
	const set = await k.runner.invoke<Item>(
		'homeassistant.setItemControl',
		{
			id: added.output.id,
			control: true,
			confirm: false,
			...(range !== undefined ? { range } : {}),
		},
		admin,
	);
	if (set.status !== 'applied') throw new Error('expected applied');
	return set.output;
}
const setClimate = (id: string, operation: string, value: unknown, who: Actor = admin) =>
	k.runner.invoke('homeassistant.setClimate', { id, operation, value }, who);
const posts = () => k.http.posted.map((p) => [p.url.replace(BASE, ''), p.json]);
const history = () =>
	sql<{ operation: string; chosen: string | null; ok: number }>`
		select operation, chosen, ok from homeassistant_switches order by at, id`
		.execute(k.ctx.db)
		.then((r) => r.rows);
const jobs = async () =>
	(
		await sql<{
			name: string;
		}>`select name from queue_jobs where name = 'homeassistant.switch'`.execute(k.ctx.db)
	).rows;

describe('who may set a thermostat', () => {
	it('is admins and members at first, never children, guests, displays or the AI', async () => {
		const can = (actor: Actor) => k.access.can(actor, 'homeassistant.climate');
		expect(can(admin)).toBe(true);
		expect(can((await k.member('member')).actor)).toBe(true);
		expect(can((await k.member('supervised')).actor)).toBe(false);
		expect(can((await k.member('guest')).actor)).toBe(false);
		const item = await thermostat();
		const display: Actor = {
			kind: 'display',
			deviceId: 'dev',
			capabilities: ['homeassistant.view', 'homeassistant.climate'],
			showNames: true,
		};
		await expect(setClimate(item.id, 'set_temperature', 22, display)).rejects.toBeTruthy();
		await expect(
			setClimate(item.id, 'set_temperature', 22, {
				kind: 'ai',
				mode: 'agent',
				source: 'mcp',
				onBehalfOf: admin.memberId,
			}),
		).rejects.toBeTruthy();
		await expect(
			setClimate(item.id, 'set_temperature', 22, (await k.member('supervised')).actor),
		).rejects.toMatchObject({ code: 'forbidden' });
		for (const app of [
			{ kind: 'app', appId: 'app_1', roleId: 'admin', mode: 'apply' },
			{ ...admin, via: { appId: 'app_1', appRoleId: 'admin', mode: 'apply' } },
		] as Actor[])
			await expect(setClimate(item.id, 'set_temperature', 22, app)).rejects.toMatchObject({
				code: 'forbidden',
			});
		expect(await jobs()).toEqual([]);
		// Only an outside agent whose key names thermostats is offered it.
		expect(k.registry.actions.get('homeassistant.setClimate')?.ai?.agentsOnly).toBe(true);
	});

	it('is not the permission to switch, and switching cannot set a thermostat', async () => {
		const item = await thermostat();
		await expect(
			k.runner.invoke(
				'homeassistant.switch',
				{ id: item.id, operation: 'set_temperature', value: 22 },
				admin,
			),
		).rejects.toMatchObject({ code: 'bad_request' });
		const light = await k.runner.invoke<Item>(
			'homeassistant.addItem',
			{ entityId: 'light.lamp', label: 'Lamp' },
			admin,
		);
		if (light.status !== 'applied') throw new Error('expected applied');
		await expect(setClimate(light.output.id, 'set_hvac_mode', 'heat')).rejects.toMatchObject({
			code: 'bad_request',
		});
	});

	it('needs the family to allow it for that thermostat', async () => {
		const added = await k.runner.invoke<Item>(
			'homeassistant.addItem',
			{ entityId: 'climate.living_room', label: 'Living room' },
			admin,
		);
		if (added.status !== 'applied') throw new Error('expected applied');
		await expect(setClimate(added.output.id, 'set_temperature', 22)).rejects.toMatchObject({
			code: 'forbidden',
		});
	});
});

describe('setting a thermostat', () => {
	it('sends a target, a mode and a preset it offers, and words them in the history', async () => {
		const item = await thermostat();
		serveState(THERMOSTAT);
		for (const service of ['set_temperature', 'set_hvac_mode', 'set_preset_mode'])
			k.http.servePost(`${BASE}/api/services/climate/${service}`, {});
		await setClimate(item.id, 'set_temperature', 22.5);
		await setClimate(item.id, 'set_hvac_mode', 'auto');
		await setClimate(item.id, 'set_preset_mode', 'eco');
		await k.worker.drain();
		expect(posts()).toEqual([
			[
				'/api/services/climate/set_temperature',
				{ entity_id: 'climate.living_room', temperature: 22.5 },
			],
			[
				'/api/services/climate/set_hvac_mode',
				{ entity_id: 'climate.living_room', hvac_mode: 'auto' },
			],
			[
				'/api/services/climate/set_preset_mode',
				{ entity_id: 'climate.living_room', preset_mode: 'eco' },
			],
		]);
		expect((await history()).map((h) => [h.operation, h.chosen, h.ok])).toEqual([
			['set_temperature', '22.5', 1],
			['set_hvac_mode', 'auto', 1],
			['set_preset_mode', 'eco', 1],
		]);
	});

	it('sends nothing off its own limits, its step, its modes or its presets', async () => {
		const item = await thermostat();
		serveState(THERMOSTAT);
		await setClimate(item.id, 'set_temperature', 31);
		await setClimate(item.id, 'set_temperature', 6.5);
		await setClimate(item.id, 'set_temperature', 21.3);
		await setClimate(item.id, 'set_hvac_mode', 'cool');
		await setClimate(item.id, 'set_preset_mode', 'boost');
		await k.worker.drain();
		expect(k.http.posted).toEqual([]);
		expect((await history()).every((h) => h.ok === 0)).toBe(true);
	});

	it('takes half a degree as the step of a thermostat that does not say its own', async () => {
		const item = await thermostat();
		const { target_temp_step: _, ...noStep } = THERMOSTAT;
		serveState(noStep);
		k.http.servePost(`${BASE}/api/services/climate/set_temperature`, {});
		await setClimate(item.id, 'set_temperature', 21.5);
		await setClimate(item.id, 'set_temperature', 21.2);
		await k.worker.drain();
		expect(posts()).toEqual([
			[
				'/api/services/climate/set_temperature',
				{ entity_id: 'climate.living_room', temperature: 21.5 },
			],
		]);
	});

	it('never sets a target in a mode that keeps a range', async () => {
		const item = await thermostat();
		const { temperature: _, ...ranged } = THERMOSTAT;
		serveState({ ...ranged, target_temp_low: 19, target_temp_high: 24 }, 'heat_cool');
		await setClimate(item.id, 'set_temperature', 22);
		await k.worker.drain();
		expect(k.http.posted).toEqual([]);
	});

	it('keeps to the family range: refused at once, and again in the job when it narrowed', async () => {
		const item = await thermostat({ low: 18, high: 24 });
		expect(item.range).toEqual({ low: 18, high: 24 });
		await expect(setClimate(item.id, 'set_temperature', 24.5)).rejects.toMatchObject({
			code: 'bad_request',
		});
		await expect(setClimate(item.id, 'set_temperature', 17.5)).rejects.toMatchObject({
			code: 'bad_request',
		});
		serveState(THERMOSTAT);
		k.http.servePost(`${BASE}/api/services/climate/set_temperature`, {});
		await setClimate(item.id, 'set_temperature', 23);
		// The family narrows the range before the job runs: the job sends nothing.
		await k.runner.invoke(
			'homeassistant.setItemControl',
			{ id: item.id, control: true, confirm: false, range: { low: 18, high: 22 } },
			admin,
		);
		await k.worker.drain();
		expect(k.http.posted).toEqual([]);
		await setClimate(item.id, 'set_temperature', 22);
		await k.worker.drain();
		expect(posts()).toHaveLength(1);
	});
});

describe('the family range', () => {
	it('is kept when not given, cleared with null, and only for a thermostat', async () => {
		const item = await thermostat({ low: 18, high: 24 });
		const set = (input: Record<string, unknown>) =>
			k.runner.invoke<Item>(
				'homeassistant.setItemControl',
				{ id: item.id, control: true, confirm: true, ...input },
				admin,
			);
		const kept = await set({});
		expect(kept.status === 'applied' && kept.output.range).toEqual({ low: 18, high: 24 });
		const cleared = await set({ range: null });
		expect(cleared.status === 'applied' && cleared.output.range).toBeNull();
		await expect(set({ range: { low: 24, high: 18 } })).rejects.toBeTruthy();
		const lamp = await k.runner.invoke<Item>(
			'homeassistant.addItem',
			{ entityId: 'light.lamp', label: 'Lamp' },
			admin,
		);
		if (lamp.status !== 'applied') throw new Error('expected applied');
		await expect(
			k.runner.invoke(
				'homeassistant.setItemControl',
				{ id: lamp.output.id, control: true, confirm: false, range: { low: 1, high: 2 } },
				admin,
			),
		).rejects.toMatchObject({ code: 'bad_request' });
	});

	it('is in what Today reads, with what the thermostat offers', async () => {
		await thermostat({ low: 18, high: 24 });
		serveState(THERMOSTAT);
		const values: Values = await k.route('homeassistant.getValues').call({ actor: admin });
		expect(values.items[0]).toMatchObject({
			range: { low: 18, high: 24 },
			control: true,
			value: {
				kind: 'state',
				domain: 'climate',
				climate: {
					target: 21,
					min: 7,
					max: 30,
					step: 0.5,
					modes: ['off', 'heat', 'auto'],
					presets: ['none', 'eco', 'away'],
				},
			},
		});
	});
});
