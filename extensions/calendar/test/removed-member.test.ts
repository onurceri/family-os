import { systemActor } from '@famos/sdk';
import { createTestKernel, type TestKernel } from '@famos/testing';
import { epochOf } from '@famos/time';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import calendar from '../src/server/index.ts';
import { wholeEvent } from './whole-event.ts';

// A member removed from the family stays on their events; the form sends their id back unseen.
const TZ = 'Europe/Istanbul';
let k: TestKernel;
let admin: Awaited<ReturnType<TestKernel['member']>>;
let gone: string;

beforeEach(async () => {
	k = await createTestKernel({ extensions: [calendar] });
	await k.runner.invoke('core.updateFamilySettings', { timeZone: TZ }, systemActor('test'));
	k.clock.set(epochOf('2026-10-05', '09:00', TZ));
	admin = await k.member('admin');
	gone = (await k.member('member', 'Gone')).actor.memberId;
});
afterEach(() => k.close());

const remove = () => k.runner.invoke('core.archiveMember', { memberId: gone }, admin.actor);

async function add(input: Record<string, unknown>) {
	const r = await k.runner.invoke<{ id: string }>('calendar.createEvent', input, admin.actor);
	if (r.status !== 'applied') throw new Error('expected applied');
	return r.output.id;
}

const weekly = () => ({
	title: 'Swimming',
	date: '2026-10-06',
	startTime: '18:00',
	memberIds: [gone, admin.actor.memberId],
	recurrence: { freq: 'weekly' as const, byDay: ['TU' as const] },
});

type Changed = { event: { memberIds: string[] }; before: Record<string, unknown> };
const change = async (input: Record<string, unknown>) => {
	const r = await k.runner.invoke<Changed>('calendar.changeEvent', input, admin.actor);
	if (r.status !== 'applied') throw new Error('expected applied');
	return r.output;
};

describe('an event of a removed member', () => {
	it('can be saved again, whole, one date or from one date on', async () => {
		const id = await add(weekly());
		await remove();
		const event = wholeEvent({ ...weekly(), location: 'Pool' });
		for (const extra of [
			{},
			{ occurrence: '2026-10-13', scope: 'this' },
			{ occurrence: '2026-10-20', scope: 'following' },
		]) {
			await expect(
				k.runner.invoke('calendar.updateEvent', { id, event, ...extra }, admin.actor),
			).resolves.toMatchObject({
				status: 'applied',
				output: { memberIds: [gone, admin.actor.memberId] },
			});
		}
	});

	it('can be changed for the series and for one date', async () => {
		const id = await add(weekly());
		await remove();
		const memberIds = [gone, admin.actor.memberId];
		await expect(change({ id, memberIds, location: 'Pool' })).resolves.toBeDefined();
		await expect(change({ id, occurrence: '2026-10-13', memberIds })).resolves.toBeDefined();
	});

	it('takes back a change that dropped them, without them', async () => {
		const id = await add(weekly());
		await remove();
		const { before } = await change({ id, memberIds: [] });
		expect((await change({ id, ...before })).event.memberIds).toEqual([admin.actor.memberId]);
	});

	it('still refuses to add them, or an unknown id, to an event', async () => {
		const id = await add({ ...weekly(), memberIds: [admin.actor.memberId] });
		await remove();
		for (const memberId of [gone, 'member_00000000-0000-7000-8000-000000000000']) {
			const event = wholeEvent({ ...weekly(), memberIds: [memberId] });
			await expect(
				k.runner.invoke('calendar.updateEvent', { id, event }, admin.actor),
			).rejects.toMatchObject({ code: 'bad_request' });
			await expect(change({ id, memberIds: [memberId] })).rejects.toMatchObject({
				code: 'bad_request',
			});
		}
	});

	it('keeps them on a subscription that is changed', async () => {
		const added = await k.runner.invoke<{ id: string }>(
			'calendar.addSubscription',
			{ name: 'School', url: 'https://school.example/cal.ics', memberIds: [gone] },
			admin.actor,
		);
		if (added.status !== 'applied') throw new Error('expected applied');
		await remove();
		await expect(
			k.runner.invoke(
				'calendar.updateSubscription',
				{ id: added.output.id, name: 'School year', memberIds: [gone] },
				admin.actor,
			),
		).resolves.toMatchObject({ status: 'applied' });
	});
});
