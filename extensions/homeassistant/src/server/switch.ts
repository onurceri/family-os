import {
	type DuplicateContext,
	defineAction,
	defineJob,
	FamosError,
	isExternalHttpError,
	type JobContext,
	personPresent,
	selfOf,
	type UnitOfWork,
} from '@famos/sdk';
import { z } from 'zod';
import {
	ALARM_MODES,
	chosenOf,
	controlDomain,
	EntityIdSchema,
	ItemIdSchema,
	isAlarm,
	isAlarmOperation,
	isClimate,
	LabelSchema,
	needsAttributes,
	type Operation,
	OperationSchema,
	SetClimateInputSchema,
	SpeedLevelSchema,
	SwitchInputSchema,
	serviceBody,
	serviceDataRule,
	serviceFor,
	withinRange,
} from '../contract/index.ts';
import { noteRightCode, noteWrongCode, triesOf } from './alarm-tries.ts';
import {
	homeassistantAlarm,
	homeassistantClimate,
	homeassistantControl,
	switchesChanged,
	switchFailed,
	valuesChanged,
} from './capabilities.ts';
import { load, recordTokenRefused } from './connection.ts';
import { recordSwitch } from './history.ts';
import { findItem, mayControl, rangeOf } from './items.ts';
import { CALL_MAX_BYTES, CALL_TIMEOUT_MS } from './limits.ts';
import { tables } from './store.ts';
import { forgetValues, request } from './values.ts';

/**
 * Switching what the family allowed, through Home Assistant. The action only checks and enqueues
 * (a call to Home Assistant changes something outside, so it happens in a job, after the commit);
 * the job calls the one service the table names for the item's domain and the operation. The
 * address is built from the table, never from the input, and the body holds the entity plus the
 * one field `SERVICE_DATA` allows for that operation, nothing else. Displays cannot run actions. An
 * agent switches only the kinds of things its key names (a person chose each when making the key),
 * as a suggestion or at once, as they chose; locks, covers and valves never.
 */

/** The part of the home a key grants for each kind of thing an agent may switch. */
const AGENT_PARTS: Partial<Record<string, string>> = {
	light: 'homeassistant.light',
	switch: 'homeassistant.switch',
	input_boolean: 'homeassistant.switch',
	button: 'homeassistant.switch',
	input_button: 'homeassistant.switch',
	fan: 'homeassistant.fan',
	humidifier: 'homeassistant.fan',
	media_player: 'homeassistant.media',
	scene: 'homeassistant.scene',
	script: 'homeassistant.scene',
	vacuum: 'homeassistant.vacuum',
	climate: 'homeassistant.climate',
	alarm_control_panel: 'homeassistant.alarmArm',
};

/** What an agent's key must grant for this item, or null when no key may switch it. */
async function agentPart(ctx: DuplicateContext, id: string): Promise<string | null> {
	const row = await tables(ctx.db)
		.selectFrom('homeassistant_items')
		.select('entity_id')
		.where('id', '=', id)
		.executeTakeFirst();
	const domain = row ? controlDomain(row.entity_id) : null;
	return (domain && AGENT_PARTS[domain]) ?? null;
}

/** What turns a switch back, where one operation simply undoes another. */
const INVERSE: Partial<Record<Operation, Operation>> = {
	turn_on: 'turn_off',
	turn_off: 'turn_on',
	media_play: 'media_pause',
	media_pause: 'media_play',
	start: 'return_to_base',
};

/** Taps on the same thing within this long are one switch. */
const DOUBLE_TAP_MS = 3_000;

const SwitchPayload = z.object({
	id: ItemIdSchema,
	operation: OperationSchema,
	/** What it sets: checked again against the contract's table before it is sent. */
	value: z.union([z.number(), z.string()]).optional(),
	level: SpeedLevelSchema.optional(),
	/** Who asked, to tell only them when it could not be done. */
	memberId: z.string().nullable(),
	/** The item's name when it was asked for; the item may be gone by the time the job runs. */
	label: LabelSchema.optional(),
	entityId: EntityIdSchema.optional(),
	/** An alarm's code, sealed by the action; opened only to be sent. */
	sealedCode: z.string().max(4096).optional(),
	/** When it was asked for: an alarm is not armed or disarmed long after. */
	askedAt: z.number().int().optional(),
});

/** An alarm order older than this when the job runs is not sent: nobody waits that long for it. */
const ALARM_FRESH_MS = 60_000;

type ItemRow = Awaited<ReturnType<typeof findItem>>;

/**
 * Asks the job to call the service: after the commit, once for taps on the same thing close
 * together. Each alarm order is its own job: two codes typed one after the other are two tries.
 */
export async function enqueueSwitch(
	uow: UnitOfWork,
	row: ItemRow,
	input: { operation: Operation; value?: number | string; level?: number; sealedCode?: string },
) {
	const memberId = selfOf(uow.actor);
	const now = uow.clock.now();
	const bucket = Math.floor(now / DOUBLE_TAP_MS);
	const alarm = isAlarm(row.entity_id);
	await uow.enqueue(
		'homeassistant.switch',
		{
			id: row.id,
			operation: input.operation,
			value: input.value,
			level: input.level,
			memberId,
			label: row.label,
			entityId: row.entity_id,
			...(alarm ? { sealedCode: input.sealedCode, askedAt: now } : {}),
		},
		alarm
			? {}
			: {
					dedupeKey: `homeassistant.switch:${row.id}:${input.operation}:${input.value ?? ''}:${bucket}`,
				},
	);
}

export const switchItem = defineAction({
	id: 'homeassistant.switch',
	title: 'Switch something through Home Assistant',
	draftTitle: 'homeassistant:draft_title_switch',
	input: SwitchInputSchema,
	output: z.object({
		ok: z.literal(true),
		id: z.string().optional(),
		operation: OperationSchema.optional(),
	}),
	requires: homeassistantControl.id,
	approval: 'ai',
	undo: ({ id, operation }) => {
		const back = operation && INVERSE[operation];
		return id && back ? { actionId: 'homeassistant.switch', input: { id, operation: back } } : null;
	},
	ai: {
		agentsOnly: true,
		direct: true,
		grant: (ctx, input: { id: string }) => agentPart(ctx, input.id),
		description:
			'Switch something the family allowed in the home: turn a light, plug, fan or media player on or off, set a speed or volume, run a scene, start or send home a vacuum.',
		guidance:
			'Use homeassistant.readHome first to find the item and its state. Only what the person asked for; never locks, covers or valves.',
	},
	async run(uow, input) {
		const row = await findItem(uow, input.id);
		if (!mayControl(row))
			throw new FamosError('forbidden', 'This item may not be switched from FamilyOS');
		// A thermostat has its own permission and its own action.
		if (isClimate(row.entity_id))
			throw new FamosError('bad_request', 'A thermostat is set with homeassistant.setClimate');
		if (isAlarm(row.entity_id))
			throw new FamosError('bad_request', 'An alarm is armed with homeassistant.setAlarm');
		if (!serviceFor(row.entity_id, input.operation))
			throw new FamosError('bad_request', 'That cannot be done to this item');
		if (!serviceBody(row.entity_id, input.operation, input.value))
			throw new FamosError('bad_request', 'That value is not allowed for this item');
		// The level only words the history: it goes with a speed and with nothing else.
		if ((input.level === undefined) === (input.operation === 'set_percentage'))
			throw new FamosError('bad_request', 'A speed comes with its level, and nothing else does');
		await enqueueSwitch(uow, row, input);
		return { ok: true as const, id: row.id, operation: input.operation };
	},
});

/**
 * Setting a thermostat the family allowed: its mode, its target or its preset. The same job sends
 * it; a target must be within the family's range for that thermostat, here and again in the job.
 */
export const setClimate = defineAction({
	id: 'homeassistant.setClimate',
	title: 'Set a thermostat through Home Assistant',
	draftTitle: 'homeassistant:draft_title_set_climate',
	input: SetClimateInputSchema,
	output: z.object({ ok: z.literal(true) }),
	requires: homeassistantClimate.id,
	approval: 'ai',
	// Home Assistant keeps no earlier setting to go back to; the person sets it again.
	undo: () => null,
	ai: {
		agentsOnly: true,
		direct: true,
		grant: (ctx, input: { id: string }) => agentPart(ctx, input.id),
		description:
			"Set a thermostat the family allowed: its mode, its target temperature (within the family's range) or its preset.",
		guidance: 'Read the thermostat with homeassistant.readHome first; change only what was asked.',
	},
	async run(uow, input) {
		// A connected app, even one acting for a member, never sets a thermostat through FamilyOS.
		if (!personPresent(uow.actor))
			throw new FamosError('forbidden', 'Only a person can set a thermostat in the home');
		const row = await findItem(uow, input.id);
		if (!isClimate(row.entity_id)) throw new FamosError('bad_request', 'This is not a thermostat');
		if (!mayControl(row))
			throw new FamosError('forbidden', 'This thermostat may not be set from FamilyOS');
		if (!serviceBody(row.entity_id, input.operation, input.value))
			throw new FamosError('bad_request', 'That value is not allowed for this thermostat');
		if (input.operation === 'set_temperature' && !withinRange(rangeOf(row), input.value as number))
			throw new FamosError('bad_request', 'That temperature is outside what the family allows');
		await enqueueSwitch(uow, row, input);
		return { ok: true as const };
	},
});

export const ArmAlarmInputSchema = z.object({
	id: ItemIdSchema,
	mode: z.enum(ALARM_MODES).describe('How to arm it: home, away, night, vacation or custom_bypass'),
});

/**
 * Arming an alarm that needs no code to arm, for an agent whose key grants it. No code is ever
 * taken or sent: an alarm that wants one refuses in Home Assistant, and disarming stays a person's.
 */
export const armAlarm = defineAction({
	id: 'homeassistant.armAlarm',
	title: 'Arm an alarm through Home Assistant',
	draftTitle: 'homeassistant:draft_title_arm_alarm',
	input: ArmAlarmInputSchema,
	output: z.object({ ok: z.literal(true) }),
	requires: homeassistantAlarm.id,
	approval: 'ai',
	// Disarming takes the code, which only a person types.
	undo: () => null,
	ai: {
		agentsOnly: true,
		direct: true,
		grant: (ctx, input: { id: string }) => agentPart(ctx, input.id),
		description:
			'Arm an alarm the family allowed, in a mode it supports, when it needs no code to arm. Nobody can disarm through an agent.',
		guidance: 'Only when the person asked to arm it.',
	},
	async run(uow, input) {
		const row = await findItem(uow, input.id);
		if (!isAlarm(row.entity_id)) throw new FamosError('bad_request', 'This is not an alarm');
		if (!mayControl(row))
			throw new FamosError('forbidden', 'This alarm may not be armed from FamilyOS');
		const tries = await triesOf(uow.db, row.id, uow.clock.now());
		if (tries.waitUntil !== null)
			throw new FamosError('limit_reached', 'Too many wrong codes; try again later', tries);
		await enqueueSwitch(uow, row, { operation: `alarm_arm_${input.mode}` });
		return { ok: true as const };
	},
});

const findRow = (ctx: JobContext, id: string) =>
	tables(ctx.db)
		.selectFrom('homeassistant_items')
		.selectAll()
		.where('id', '=', id)
		.executeTakeFirst();

export const switchJob = defineJob({
	name: 'homeassistant.switch',
	payload: SwitchPayload,
	timeoutMs: 2 * CALL_TIMEOUT_MS,
	// One more try when Home Assistant did not answer; never more, a switch is wanted now.
	maxAttempts: 2,
	async handle(
		ctx,
		{ id, operation, value, level, memberId, label, entityId, sealedCode, askedAt },
		run,
	) {
		const row = await findRow(ctx, id);
		const record = async (ok: boolean) => {
			const entity = row?.entity_id ?? entityId;
			const name = label ?? row?.label;
			if (!entity || !name) return;
			await recordSwitch(ctx, {
				id: run.id,
				itemId: id,
				entityId: entity,
				label: name,
				operation,
				level: level ?? null,
				chosen: chosenOf(operation, value),
				memberId,
				ok,
			});
			await ctx.events.emit(switchesChanged, {});
		};
		const failed = async (reason?: 'wrong_code' | 'waiting') => {
			await record(false);
			if (memberId)
				await ctx.events.emitTo(memberId, switchFailed, { id, ...(reason ? { reason } : {}) });
		};
		// An alarm: only fresh, only while FamilyOS is not waiting after wrong codes, and its code
		// opened only now. A code that cannot be opened is not sent as no code.
		const alarm = isAlarmOperation(operation);
		let alarmCode: string | null = null;
		if (alarm) {
			const now = ctx.clock.now();
			if (
				!row ||
				!isAlarm(row.entity_id) ||
				askedAt === undefined ||
				now - askedAt > ALARM_FRESH_MS
			) {
				ctx.logger.info({ status: 'not_sent' }, 'home assistant switch');
				return failed();
			}
			if ((await triesOf(ctx.db, row.id, now)).waitUntil !== null) {
				ctx.logger.info({ status: 'waiting' }, 'home assistant switch');
				return failed('waiting');
			}
			if (sealedCode !== undefined) {
				alarmCode = ctx.secrets.open(sealedCode);
				if (alarmCode === null) {
					ctx.logger.info({ status: 'not_sent' }, 'home assistant switch');
					return failed();
				}
			}
		}
		// Removed, or no longer allowed, since it was asked for: nothing is sent.
		const service = row && mayControl(row) ? serviceFor(row.entity_id, operation) : null;
		const connection = await load(ctx.db);
		const token = connection ? ctx.secrets.open(connection.sealed_token) : null;
		// A rule that depends on the entity's own attributes (its limits or options) reads them now.
		const rule = row ? serviceDataRule(row.entity_id, operation) : null;
		let attributes: Record<string, unknown> | undefined;
		if (row && rule && needsAttributes(rule) && connection && token !== null) {
			try {
				const read = await ctx.http.get(
					request(
						connection.base_url,
						token,
						`/api/states/${row.entity_id}`,
						CALL_TIMEOUT_MS,
						CALL_MAX_BYTES,
					),
				);
				const parsed: unknown = read.status === 200 ? JSON.parse(read.text) : null;
				const found = (parsed as { attributes?: unknown } | null)?.attributes;
				attributes =
					typeof found === 'object' && found !== null && !Array.isArray(found)
						? (found as Record<string, unknown>)
						: {};
			} catch {
				attributes = {};
			}
		}
		const body = row ? serviceBody(row.entity_id, operation, value, attributes) : null;
		// A target is sent only within the family's range as it is now, and only to a thermostat
		// that keeps one target (in a heat-and-cool mode it keeps two, set in Home Assistant).
		const target =
			operation !== 'set_temperature' ||
			(row !== undefined &&
				typeof value === 'number' &&
				withinRange(rangeOf(row), value) &&
				typeof attributes?.temperature === 'number');
		if (!row || !service || !body || !target || !connection || token === null) {
			ctx.logger.info({ status: 'not_sent' }, 'home assistant switch');
			return failed();
		}
		try {
			await ctx.http.post({
				url: `${connection.base_url}/api/services/${service.domain}/${service.service}`,
				json: alarmCode === null ? body : { ...body, code: alarmCode },
				allowLocal: true,
				headers: { authorization: `Bearer ${token}`, accept: 'application/json' },
				timeoutMs: CALL_TIMEOUT_MS,
				maxBytes: CALL_MAX_BYTES,
			});
		} catch (error) {
			const code = isExternalHttpError(error) ? error.code : 'failed';
			// Only the outcome: the address, the token and what was sent stay out of logs.
			ctx.logger.info({ status: code, attempt: run.attempt }, 'home assistant switch');
			if (code === 'http_401' || code === 'http_403') {
				await recordTokenRefused(ctx, connection.updated_at);
				return failed();
			}
			// Home Assistant refuses a wrong alarm code as a bad request.
			if (alarm && sealedCode !== undefined && code === 'http_400') {
				const left = await noteWrongCode(ctx.db, id, ctx.clock.now());
				return failed(left.waitUntil === null ? 'wrong_code' : 'waiting');
			}
			// No answer: the queue tries once more, then it is given up like any other failure.
			const transient = code === 'timeout' || code === 'unreachable' || /^http_5\d\d$/.test(code);
			if (transient && run.attempt < run.maxAttempts) throw error;
			return failed();
		}
		ctx.logger.info({ status: 'ok' }, 'home assistant switch');
		if (alarm && sealedCode !== undefined) await noteRightCode(ctx.db, id);
		await record(true);
		forgetValues(ctx);
		await ctx.events.emit(valuesChanged, { id });
	},
});
