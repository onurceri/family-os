import type { Actor, AgentGrants, MemberId } from '@famos/sdk';
import { createTestKernel, type TestKernel } from '@famos/testing';
import { sql } from 'kysely';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Item } from '../src/contract/index.ts';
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

/** An outside agent with a key the admin made, granting what the test names. */
const agent = (grants: AgentGrants): Actor => ({
	kind: 'ai',
	mode: 'agent',
	source: 'mcp',
	sourceId: 'key_1',
	onBehalfOf: admin.memberId as MemberId,
	roleId: admin.roleId,
	scope: 'read_write',
	grants,
});

async function allowed(entityId: string): Promise<Item> {
	const r = await k.runner.invoke<Item>(
		'homeassistant.addItem',
		{ entityId, label: entityId },
		admin,
	);
	if (r.status !== 'applied') throw new Error('expected applied');
	await k.runner.invoke(
		'homeassistant.setItemControl',
		{ id: r.output.id, control: true, confirm: true },
		admin,
	);
	return r.output;
}

const switchJobs = async () =>
	(
		await sql<{ payload: string }>`select payload from queue_jobs
			where name = 'homeassistant.switch'`.execute(k.ctx.db)
	).rows.map((r) => JSON.parse(r.payload) as { operation: string; memberId: string | null });
const drafts = async () =>
	(await sql<{ status: string }>`select status from core_drafts`.execute(k.ctx.db)).rows;

describe('an agent switching in the home', () => {
	it('switches a light at once when its key grants lights directly, as the key’s owner', async () => {
		const light = await allowed('light.kitchen');
		const result = await k.runner.invoke(
			'homeassistant.switch',
			{ id: light.id, operation: 'turn_on' },
			agent({ homeassistant: 'read', 'homeassistant.light': 'direct' }),
		);
		expect(result.status).toBe('applied');
		expect(await switchJobs()).toEqual([
			expect.objectContaining({ operation: 'turn_on', memberId: admin.memberId }),
		]);
		// Recorded as the owner's approved suggestion, so it can be taken back.
		expect(await drafts()).toEqual([{ status: 'applied' }]);
	});

	it('only suggests when its key grants lights as suggestions', async () => {
		const light = await allowed('light.kitchen');
		const result = await k.runner.invoke(
			'homeassistant.switch',
			{ id: light.id, operation: 'turn_on' },
			agent({ 'homeassistant.light': 'propose' }),
		);
		expect(result.status).toBe('drafted');
		expect(await switchJobs()).toEqual([]);
	});

	it('is refused a kind of thing its key does not name, even with the whole home granted', async () => {
		const plug = await allowed('switch.kettle');
		for (const grants of [
			{ homeassistant: 'direct' },
			{ 'homeassistant.light': 'direct' },
			{ 'homeassistant.switch': 'read' },
		] as AgentGrants[])
			await expect(
				k.runner.invoke(
					'homeassistant.switch',
					{ id: plug.id, operation: 'turn_on' },
					agent(grants),
				),
				JSON.stringify(grants),
			).rejects.toMatchObject({ code: 'forbidden' });
		expect(await switchJobs()).toEqual([]);
		expect(await drafts()).toEqual([]);
	});

	it('never opens a lock, a cover or a valve, whatever the key says', async () => {
		const every = Object.fromEntries(
			['light', 'switch', 'fan', 'media', 'scene', 'vacuum', 'climate', 'alarmArm'].map((p) => [
				`homeassistant.${p}`,
				'direct',
			]),
		) as AgentGrants;
		for (const entityId of ['lock.front_door', 'cover.garage', 'valve.water']) {
			const item = await allowed(entityId);
			const operation = entityId.startsWith('lock')
				? 'unlock'
				: entityId.startsWith('cover')
					? 'open_cover'
					: 'open_valve';
			await expect(
				k.runner.invoke('homeassistant.switch', { id: item.id, operation }, agent(every)),
				entityId,
			).rejects.toMatchObject({ code: 'forbidden' });
		}
		expect(await switchJobs()).toEqual([]);
	});

	it('is refused to the app’s own AI and to a key made before keys chose areas', async () => {
		const light = await allowed('light.kitchen');
		const assistant: Actor = {
			kind: 'ai',
			mode: 'conversation',
			source: 'assistant',
			onBehalfOf: admin.memberId as MemberId,
		};
		const legacy = agent({ '*': 'propose' });
		for (const who of [assistant, legacy])
			await expect(
				k.runner.invoke('homeassistant.switch', { id: light.id, operation: 'turn_on' }, who),
			).rejects.toMatchObject({ code: 'forbidden' });
		expect(await drafts()).toEqual([]);
	});

	it('is offered only the switching its key grants', () => {
		const ids = (grants: AgentGrants) =>
			k.ctx.actions
				.aiCatalog({ actor: agent(grants) })
				.map((a) => a.id)
				.filter((id) => id.startsWith('homeassistant.'))
				.sort();
		expect(ids({ homeassistant: 'read' })).toEqual([]);
		expect(ids({ 'homeassistant.light': 'propose' })).toEqual([
			'homeassistant.armAlarm',
			'homeassistant.setClimate',
			'homeassistant.switch',
		]);
	});
});

describe('an agent and the alarm', () => {
	it('arms one when its key grants arming, with no code, and can never disarm', async () => {
		const alarm = await allowed('alarm_control_panel.home');
		const key = agent({ 'homeassistant.alarmArm': 'direct' });
		const armed = await k.runner.invoke(
			'homeassistant.armAlarm',
			{ id: alarm.id, mode: 'away' },
			key,
		);
		expect(armed.status).toBe('applied');
		const [job] = await switchJobs();
		expect(job).toMatchObject({ operation: 'alarm_arm_away' });
		expect(job).not.toHaveProperty('sealedCode');
		await expect(
			k.runner.invoke(
				'homeassistant.setAlarm',
				{ id: alarm.id, operation: 'alarm_disarm', code: '1234' },
				key,
			),
		).rejects.toMatchObject({ code: 'forbidden' });
		await expect(
			k.runner.invoke(
				'homeassistant.switch',
				{ id: alarm.id, operation: 'alarm_disarm' },
				agent({ 'homeassistant.alarmArm': 'direct' }),
			),
		).rejects.toBeTruthy();
	});

	it('is refused arming without the part, even with lights granted', async () => {
		const alarm = await allowed('alarm_control_panel.home');
		await expect(
			k.runner.invoke(
				'homeassistant.armAlarm',
				{ id: alarm.id, mode: 'away' },
				agent({ 'homeassistant.light': 'direct' }),
			),
		).rejects.toMatchObject({ code: 'forbidden' });
	});
});
