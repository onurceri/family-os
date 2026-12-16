import { type Actor, ExternalHttpError } from '@famos/sdk';
import { createTestKernel, type TestKernel } from '@famos/testing';
import { sql } from 'kysely';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ALARM_TRIES, ALARM_WAIT_MS, type Item } from '../src/contract/index.ts';
import homeassistant from '../src/server/index.ts';
import { connectHomeAssistant } from './connect.ts';

const BASE = 'http://192.168.1.20:8123';
const TOKEN = 'eyJhbGciOiJIUzI1NiJ9.sentinel-payload.sentinel-signature';
const CODE = '4711';
const DISARM = `${BASE}/api/services/alarm_control_panel/alarm_disarm`;
const ARM_AWAY = `${BASE}/api/services/alarm_control_panel/alarm_arm_away`;

let k: TestKernel;
let admin: Actor & { kind: 'member' };
const failures: { memberId: string; name: string; payload: unknown }[] = [];

beforeEach(async () => {
	k = await createTestKernel({ extensions: [homeassistant] });
	admin = (await k.member('admin', 'Deniz')).actor;
	await connectHomeAssistant(k, admin, BASE, TOKEN);
	await k.worker.drain();
	failures.length = 0;
	k.bus.onMember((memberId, name, payload) => void failures.push({ memberId, name, payload }));
});
afterEach(() => k.close());

async function alarm(control = true): Promise<Item> {
	const added = await k.runner.invoke<Item>(
		'homeassistant.addItem',
		{ entityId: 'alarm_control_panel.home', label: 'Alarm' },
		admin,
	);
	if (added.status !== 'applied') throw new Error('expected applied');
	if (!control) return added.output;
	const set = await k.runner.invoke<Item>(
		'homeassistant.setItemControl',
		{ id: added.output.id, control: true, confirm: false },
		admin,
	);
	if (set.status !== 'applied') throw new Error('expected applied');
	return set.output;
}
const setAlarm = (id: string, operation: string, code?: string, who: Actor = admin) =>
	k.runner.invoke(
		'homeassistant.setAlarm',
		{ id, operation, ...(code === undefined ? {} : { code }) },
		who,
	);
const posts = () => k.http.posted.map((p) => [p.url.replace(BASE, ''), p.json]);
const history = () =>
	sql<{ operation: string; chosen: string | null; ok: number }>`
		select operation, chosen, ok from homeassistant_switches order by at, id`
		.execute(k.ctx.db)
		.then((r) => r.rows);
const tries = (id: string) =>
	k.route('homeassistant.getAlarmTries').call({ actor: admin, query: { id } });
const everything = async () => {
	const rows: unknown[] = [];
	for (const table of [
		'queue_jobs',
		'homeassistant_switches',
		'homeassistant_alarm_tries',
		'core_audit_log',
		'core_drafts',
	]) {
		const found = await sql.raw(`select * from ${table}`).execute(k.ctx.db);
		rows.push(...found.rows);
	}
	return JSON.stringify(rows);
};

describe('who may arm and disarm', () => {
	it('is admins only at first, never members, children, guests, displays, apps or the AI', async () => {
		const can = (actor: Actor) => k.access.can(actor, 'homeassistant.alarm');
		expect(can(admin)).toBe(true);
		for (const role of ['member', 'supervised', 'guest'] as const)
			expect(can((await k.member(role)).actor), role).toBe(false);
		const item = await alarm();
		const member = (await k.member('member', 'Alex')).actor;
		await expect(setAlarm(item.id, 'alarm_disarm', CODE, member)).rejects.toMatchObject({
			code: 'forbidden',
		});
		const display: Actor = {
			kind: 'display',
			deviceId: 'dev',
			capabilities: ['homeassistant.view', 'homeassistant.alarm'],
			showNames: true,
		};
		await expect(setAlarm(item.id, 'alarm_disarm', CODE, display)).rejects.toBeTruthy();
		for (const ai of [
			{ kind: 'ai', mode: 'agent', source: 'mcp', onBehalfOf: admin.memberId },
			{ kind: 'ai', mode: 'conversation', source: 'assistant', onBehalfOf: admin.memberId },
		] as Actor[])
			await expect(setAlarm(item.id, 'alarm_disarm', CODE, ai)).rejects.toBeTruthy();
		for (const app of [
			{ kind: 'app', appId: 'app_1', roleId: 'admin', mode: 'apply' },
			{ ...admin, via: { appId: 'app_1', appRoleId: 'admin', mode: 'apply' } },
		] as Actor[])
			await expect(setAlarm(item.id, 'alarm_disarm', CODE, app)).rejects.toMatchObject({
				code: 'forbidden',
			});
		await k.worker.drain();
		expect(k.http.posted).toEqual([]);
		expect(k.registry.actions.get('homeassistant.setAlarm')?.ai).toBeUndefined();
		// No draft anywhere keeps a code.
		expect(await everything()).not.toContain(CODE);
	});

	it('needs the family to allow it for that alarm, and switching never arms one', async () => {
		const shown = await alarm(false);
		await expect(setAlarm(shown.id, 'alarm_disarm', CODE)).rejects.toMatchObject({
			code: 'forbidden',
		});
		await k.runner.invoke(
			'homeassistant.setItemControl',
			{ id: shown.id, control: true, confirm: false },
			admin,
		);
		const item = shown;
		await expect(
			k.runner.invoke('homeassistant.switch', { id: item.id, operation: 'alarm_disarm' }, admin),
		).rejects.toMatchObject({ code: 'bad_request' });
		const light = await k.runner.invoke<Item>(
			'homeassistant.addItem',
			{ entityId: 'light.lamp', label: 'Lamp' },
			admin,
		);
		if (light.status !== 'applied') throw new Error('expected applied');
		await expect(setAlarm(light.output.id, 'alarm_disarm', CODE)).rejects.toMatchObject({
			code: 'bad_request',
		});
		// Triggering it is not an operation at all.
		await expect(setAlarm(item.id, 'alarm_trigger', CODE)).rejects.toBeTruthy();
		await k.worker.drain();
		expect(k.http.posted).toEqual([]);
	});
});

describe('the code', () => {
	it('is passed to Home Assistant once, with the entity and nothing else', async () => {
		const item = await alarm();
		k.http.servePost(DISARM, {});
		await setAlarm(item.id, 'alarm_disarm', CODE);
		await k.worker.drain();
		expect(posts()).toEqual([
			[
				'/api/services/alarm_control_panel/alarm_disarm',
				{ entity_id: 'alarm_control_panel.home', code: CODE },
			],
		]);
		expect(await history()).toEqual([{ operation: 'alarm_disarm', chosen: null, ok: 1 }]);
	});

	it('is kept nowhere: not in the job, the history, the audit or the logs', async () => {
		const item = await alarm();
		const lines: unknown[] = [];
		const ctx = k.contextFor('homeassistant');
		const original = ctx.logger.info;
		// biome-ignore lint/suspicious/noExplicitAny: a spy over the logger's overloads.
		(ctx.logger as any).info = (...args: unknown[]) => void lines.push(args);
		try {
			k.http.servePost(DISARM, new ExternalHttpError('http_400'));
			await setAlarm(item.id, 'alarm_disarm', CODE);
			// Before the job ran: the queue holds it sealed.
			expect(await everything()).not.toContain(CODE);
			await k.worker.drain();
		} finally {
			// biome-ignore lint/suspicious/noExplicitAny: restoring the spy.
			(ctx.logger as any).info = original;
		}
		expect(await everything()).not.toContain(CODE);
		expect(JSON.stringify(lines)).not.toContain(CODE);
		expect(JSON.stringify(failures)).not.toContain(CODE);
	});

	it('is left out when none is typed: an alarm that arms without one', async () => {
		const item = await alarm();
		k.http.servePost(ARM_AWAY, {});
		await setAlarm(item.id, 'alarm_arm_away');
		await k.worker.drain();
		expect(posts()).toEqual([
			[
				'/api/services/alarm_control_panel/alarm_arm_away',
				{ entity_id: 'alarm_control_panel.home' },
			],
		]);
		expect(await history()).toEqual([{ operation: 'alarm_arm_away', chosen: null, ok: 1 }]);
	});

	it('is too long past 64 characters, and never an empty one', async () => {
		const item = await alarm();
		await expect(setAlarm(item.id, 'alarm_disarm', 'x'.repeat(65))).rejects.toBeTruthy();
		await expect(setAlarm(item.id, 'alarm_disarm', '')).rejects.toBeTruthy();
	});

	it('is two tries when typed twice in a row, never one', async () => {
		const item = await alarm();
		k.http.servePost(DISARM, new ExternalHttpError('http_400'));
		await setAlarm(item.id, 'alarm_disarm', '1111');
		await setAlarm(item.id, 'alarm_disarm', '2222');
		await k.worker.drain();
		expect(posts().map(([, body]) => (body as { code: string }).code)).toEqual(['1111', '2222']);
	});
});

describe('wrong codes', () => {
	it('tells only the one who typed it, and counts down', async () => {
		const item = await alarm();
		k.http.servePost(DISARM, new ExternalHttpError('http_400'));
		await setAlarm(item.id, 'alarm_disarm', '0000');
		await k.worker.drain();
		expect(failures).toEqual([
			{
				memberId: admin.memberId,
				name: 'homeassistant.switch.failed',
				payload: { id: item.id, reason: 'wrong_code' },
			},
		]);
		expect(await tries(item.id)).toEqual({ left: ALARM_TRIES - 1, waitUntil: null });
		expect(await history()).toEqual([{ operation: 'alarm_disarm', chosen: null, ok: 0 }]);
	});

	it(`waits after ${ALARM_TRIES} in a row, sends none meanwhile, then counts again`, async () => {
		const item = await alarm();
		k.http.servePost(DISARM, new ExternalHttpError('http_400'));
		for (let i = 0; i < ALARM_TRIES; i++) {
			await setAlarm(item.id, 'alarm_disarm', `000${i}`);
			await k.worker.drain();
		}
		expect(failures.at(-1)?.payload).toEqual({ id: item.id, reason: 'waiting' });
		const waitUntil = k.clock.now() + ALARM_WAIT_MS;
		expect(await tries(item.id)).toEqual({ left: 0, waitUntil });
		await expect(setAlarm(item.id, 'alarm_disarm', CODE)).rejects.toMatchObject({
			code: 'limit_reached',
		});
		expect(k.http.posted).toHaveLength(ALARM_TRIES);

		k.clock.advance(ALARM_WAIT_MS);
		expect(await tries(item.id)).toEqual({ left: ALARM_TRIES, waitUntil: null });
		k.http.servePost(DISARM, {});
		await setAlarm(item.id, 'alarm_disarm', CODE);
		await k.worker.drain();
		expect(k.http.posted).toHaveLength(ALARM_TRIES + 1);
	});

	it('starts again after a right one', async () => {
		const item = await alarm();
		k.http.servePost(DISARM, new ExternalHttpError('http_400'));
		await setAlarm(item.id, 'alarm_disarm', '0000');
		await k.worker.drain();
		k.http.servePost(DISARM, {});
		await setAlarm(item.id, 'alarm_disarm', CODE);
		await k.worker.drain();
		expect(await tries(item.id)).toEqual({ left: ALARM_TRIES, waitUntil: null });
	});

	it('are not what an alarm without a code refuses, or a refused token', async () => {
		const item = await alarm();
		k.http.servePost(ARM_AWAY, new ExternalHttpError('http_400'));
		await setAlarm(item.id, 'alarm_arm_away');
		await k.worker.drain();
		k.http.servePost(DISARM, new ExternalHttpError('http_401'));
		await setAlarm(item.id, 'alarm_disarm', CODE);
		await k.worker.drain();
		expect(failures.map((f) => f.payload)).toEqual([{ id: item.id }, { id: item.id }]);
		expect(await tries(item.id)).toEqual({ left: ALARM_TRIES, waitUntil: null });
	});

	it('are told only to those who may arm', () => {
		const route = k.registry.routes.find(
			(r) => r.route.operationId === 'homeassistant.getAlarmTries',
		);
		// The HTTP adapter turns the route's capability into a refusal before the handler runs.
		expect(route?.route.requires).toBe('homeassistant.alarm');
	});
});

describe('the job', () => {
	it('sends nothing an hour late, nor once the alarm is no longer allowed', async () => {
		const item = await alarm();
		k.http.servePost(DISARM, {});
		await setAlarm(item.id, 'alarm_disarm', CODE);
		k.clock.advance(60 * 60 * 1000);
		await k.worker.drain();
		await setAlarm(item.id, 'alarm_disarm', CODE);
		await k.runner.invoke(
			'homeassistant.setItemControl',
			{ id: item.id, control: false, confirm: false },
			admin,
		);
		await k.worker.drain();
		expect(k.http.posted).toEqual([]);
		expect(failures.map((f) => f.payload)).toEqual([{ id: item.id }, { id: item.id }]);
	});

	it('sends nothing while FamilyOS waits, even when asked for before', async () => {
		const item = await alarm();
		k.http.servePost(DISARM, new ExternalHttpError('http_400'));
		for (let i = 0; i < ALARM_TRIES - 1; i++) {
			await setAlarm(item.id, 'alarm_disarm', `000${i}`);
			await k.worker.drain();
		}
		await setAlarm(item.id, 'alarm_disarm', '0009');
		await setAlarm(item.id, 'alarm_disarm', CODE);
		await k.worker.drain();
		expect(k.http.posted).toHaveLength(ALARM_TRIES);
		expect(failures.at(-1)?.payload).toEqual({ id: item.id, reason: 'waiting' });
	});
});

describe('the history', () => {
	it('shows arming and disarming only to those who see whether the alarm is on', async () => {
		const item = await alarm();
		k.http.servePost(DISARM, {});
		await setAlarm(item.id, 'alarm_disarm', CODE);
		await k.worker.drain();
		const read = async (actor: Actor) =>
			(
				(await k.route('homeassistant.getSwitchHistory').call({ actor, query: {} })) as {
					entries: { operation: string }[];
				}
			).entries.map((e) => e.operation);
		expect(await read(admin)).toEqual(['alarm_disarm']);
		expect(await read((await k.member('guest')).actor)).toEqual([]);
		const display = (alarmStatus: boolean): Actor => ({
			kind: 'display',
			deviceId: 'dev',
			capabilities: ['homeassistant.view', ...(alarmStatus ? ['homeassistant.alarmStatus'] : [])],
			showNames: false,
		});
		expect(await read(display(false))).toEqual([]);
		expect(await read(display(true))).toEqual(['alarm_disarm']);
	});
});
