import { systemActor } from '@famos/sdk';
import { createFakeChannel, createTestKernel, type TestKernel } from '@famos/testing';
import { epochOf } from '@famos/time';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import calendar from '../src/server/index.ts';
import { wholeEvent } from './whole-event.ts';

// A date moved out of a series is rewritten when the series is split or restored; its reminder
// has to survive that.
const TZ = 'Europe/Istanbul';
let k: TestKernel;
let channel: ReturnType<typeof createFakeChannel>;
let admin: Awaited<ReturnType<TestKernel['member']>>;
let id: string;

const at = (date: string, time: string) => epochOf(date, time, TZ);
const weekly = {
	title: 'Swimming',
	date: '2026-10-06',
	startTime: '18:00',
	recurrence: { freq: 'weekly' as const, byDay: ['TU' as const] },
};

beforeEach(async () => {
	channel = createFakeChannel('web');
	k = await createTestKernel({ extensions: [calendar], channels: [channel] });
	await k.runner.invoke('core.updateFamilySettings', { timeZone: TZ }, systemActor('test'));
	k.clock.set(at('2026-10-05', '09:00'));
	admin = await k.member('admin');
	const made = await k.runner.invoke<{ id: string }>('calendar.createEvent', weekly, admin.actor);
	if (made.status !== 'applied') throw new Error('expected applied');
	id = made.output.id;
	// 20 October moves to Wednesday the 21st.
	await k.runner.invoke(
		'calendar.changeEvent',
		{ id, occurrence: '2026-10-20', date: '2026-10-21' },
		admin.actor,
	);
});
afterEach(() => k.close());

async function sentAt(date: string, time: string) {
	k.clock.set(at(date, time) - 1);
	await k.worker.drain();
	const already = channel.sent.length;
	k.clock.set(at(date, time));
	await k.worker.drain();
	return channel.sent.length - already;
}

describe('the reminder of a date moved out of a series', () => {
	it('survives splitting the series before that date', async () => {
		k.clock.set(at('2026-10-05', '09:05'));
		await k.runner.invoke(
			'calendar.updateEvent',
			{ id, event: wholeEvent(weekly), occurrence: '2026-10-13', scope: 'following' },
			admin.actor,
		);
		expect(await sentAt('2026-10-21', '17:30')).toBe(1);
	});

	it('comes back when the deleted series is restored', async () => {
		await k.runner.invoke('calendar.deleteEvent', { id }, admin.actor);
		k.clock.set(at('2026-10-05', '09:05'));
		await k.runner.invoke('calendar.restoreEvent', { id }, admin.actor);
		expect(await sentAt('2026-10-21', '17:30')).toBe(1);
	});
});
