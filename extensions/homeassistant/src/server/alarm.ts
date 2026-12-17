import { defineAction, defineRoute, FamosError, personPresent } from '@famos/sdk';
import { z } from 'zod';
import { AlarmTriesSchema, ItemIdSchema, isAlarm, SetAlarmInputSchema } from '../contract/index.ts';
import { triesOf } from './alarm-tries.ts';
import { homeassistantAlarm } from './capabilities.ts';
import { findItem, mayControl } from './items.ts';
import { enqueueSwitch } from './switch.ts';

/**
 * Arming and disarming an alarm panel the family allowed. The code is typed each time and passed
 * to Home Assistant once: the action seals it into the job that sends it (a database copy alone
 * does not reveal it), and nothing keeps, logs or shows it. Home Assistant checks the code; after
 * `ALARM_TRIES` wrong ones in a row FamilyOS sends none for `ALARM_WAIT_MS`, so the code cannot be
 * guessed through FamilyOS.
 */

export const setAlarm = defineAction({
	id: 'homeassistant.setAlarm',
	agent: {
		never:
			'Disarming the alarm, or arming it with a code, is a person’s own act; an agent may only arm one that needs no code (homeassistant.armAlarm).',
	},
	title: 'Arm or disarm an alarm through Home Assistant',
	input: SetAlarmInputSchema,
	output: z.object({ ok: z.literal(true) }),
	requires: homeassistantAlarm.id,
	approval: 'never',
	// Never a draft: a draft would keep the code, and arming is a person's own act.
	refuseProposal: async () => 'Only a person can arm or disarm the alarm.',
	async run(uow, input) {
		// A connected app, even one acting for a member, never arms or disarms through FamilyOS.
		if (!personPresent(uow.actor))
			throw new FamosError('forbidden', 'Only a person can arm or disarm the alarm');
		const row = await findItem(uow, input.id);
		if (!isAlarm(row.entity_id)) throw new FamosError('bad_request', 'This is not an alarm');
		if (!mayControl(row))
			throw new FamosError('forbidden', 'This alarm may not be armed or disarmed from FamilyOS');
		const tries = await triesOf(uow.db, row.id, uow.clock.now());
		if (tries.waitUntil !== null)
			throw new FamosError('limit_reached', 'Too many wrong codes; try again later', tries);
		await enqueueSwitch(uow, row, {
			operation: input.operation,
			sealedCode: input.code === undefined ? undefined : uow.secrets.seal(input.code),
		});
		return { ok: true as const };
	},
});

export const getAlarmTries = defineRoute({
	method: 'get',
	path: '/alarm-tries',
	operationId: 'homeassistant.getAlarmTries',
	summary: 'How many codes may still be tried on an alarm, and until when FamilyOS waits',
	requires: homeassistantAlarm.id,
	query: z.object({ id: ItemIdSchema }),
	response: AlarmTriesSchema,
	async handle(ctx, { query }) {
		return triesOf(ctx.db, query.id, ctx.clock.now());
	},
});
