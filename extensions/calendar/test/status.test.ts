import { systemActor } from '@famos/sdk';
import { createTestKernel, repoTranslate, type TestKernel } from '@famos/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getStatus } from '../src/server/event-routes.ts';
import calendar from '../src/server/index.ts';

let k: TestKernel;

beforeEach(async () => {
	k = await createTestKernel({ extensions: [calendar], translate: repoTranslate() });
});
afterEach(() => k.close());

const empty = async () =>
	((await k.route(getStatus.operationId).call({})) as { empty: boolean }).empty;

describe('whether the calendar holds anything', () => {
	it('is empty until an event is added, however far off, and again once it is deleted', async () => {
		expect(await empty()).toBe(true);
		const made = await k.runner.invoke<{ id: string }>(
			'calendar.createEvent',
			{ title: 'Trip', date: '2031-06-01', allDay: true },
			systemActor('test'),
		);
		if (made.status !== 'applied') throw new Error('expected applied');
		expect(await empty()).toBe(false);
		await k.runner.invoke('calendar.deleteEvent', { id: made.output.id }, systemActor('test'));
		expect(await empty()).toBe(true);
	});

	it('is not empty while a calendar is followed', async () => {
		await k.runner.invoke(
			'calendar.addSubscription',
			{ name: 'School', url: 'https://example.org/school.ics', color: '#3366aa' },
			systemActor('test'),
		);
		expect(await empty()).toBe(false);
	});
});
