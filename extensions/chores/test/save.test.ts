import { expect, it } from 'vitest';
import type { Chore } from '../src/contract/index.ts';
import { fromChore } from '../src/web/form.ts';
import { type SaveCalls, saveChanges } from '../src/web/save.ts';

const chore: Chore = {
	id: 'chore_1' as Chore['id'],
	version: 1,
	title: 'Dishes',
	notes: null,
	recurrence: { freq: 'daily', interval: 1 },
	startDate: '2026-10-06',
	nextDue: '2026-10-06',
	overdue: false,
	rotation: 'fixed',
	assigneeId: 'a',
	assigneeIds: ['a'],
	points: null,
	lastDone: null,
	createdAt: 0,
	updatedAt: 0,
};

it('saves again after a later step failed, without repeating the steps that worked', async () => {
	let server = chore;
	const sent: string[] = [];
	let pointsFail = true;
	const calls: SaveCalls = {
		async updateChore({ chore: details }, version) {
			if (version !== server.version) throw new Error('changed meanwhile');
			sent.push('update');
			server = { ...server, title: details.title, version: server.version + 1 };
			return { outcome: 'applied', chore: server };
		},
		async setAssignees(_id, memberIds) {
			sent.push('people');
			server = { ...server, assigneeIds: memberIds, version: server.version + 1 };
			return { outcome: 'applied', chore: server };
		},
		async setPoints() {
			if (pointsFail) throw new Error('offline');
			sent.push('points');
			return 'applied';
		},
	};
	let original = chore;
	let form = { ...fromChore(chore), title: 'Wash up', assigneeIds: ['a', 'b'], points: '5' };
	const save = () =>
		saveChanges(calls, original, form, { today: '2026-10-06', pointsOn: true }, (c, f) => {
			original = c;
			form = f;
		});

	await expect(save()).rejects.toThrow('offline');
	expect(form).toMatchObject({ title: 'Wash up', assigneeIds: ['a', 'b'], points: '5' });
	pointsFail = false;
	await expect(save()).resolves.toBe('applied');
	expect(sent).toEqual(['update', 'people', 'update', 'points']);
});
