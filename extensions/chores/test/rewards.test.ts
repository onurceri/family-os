import type { TestKernel } from '@famos/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type {
	Chore,
	MarkDoneResult,
	PointsHistory,
	PointsOverview,
	Reward,
} from '../src/contract/index.ts';
import { applied, at, createKernel, mayCall, type Person, person } from './support.ts';

let k: TestKernel;
let channel: Awaited<ReturnType<typeof createKernel>>['channel'];
let ayse: Person; // admin: manages and approves
let bora: Person; // member: may not approve points unless their role is given it
let deniz: Person; // supervised: collects points

beforeEach(async () => {
	({ k, channel } = await createKernel());
	ayse = await person(k, 'admin', 'Ayşe');
	bora = await person(k, 'member', 'Bora');
	deniz = await person(k, 'supervised', 'Deniz');
});
afterEach(() => k.close());

const TODAY = '2026-10-06';

const chore = async (input: Record<string, unknown> = {}) => {
	const { points: earns = 5, ...rest } = input;
	const c = await applied<Chore>(
		k,
		'chores.createChore',
		{ title: 'Feed the cat', startDate: TODAY, assigneeIds: [deniz.id], ...rest },
		ayse.actor,
	);
	if (earns === null) return c;
	await applied(k, 'chores.setPoints', { id: c.id, points: earns }, ayse.actor);
	return { ...c, points: earns as number };
};
const setUp = async (collectors = [deniz.id]) => {
	await applied(k, 'chores.setRewardsOn', { on: true }, ayse.actor);
	await applied(k, 'chores.setCollectors', { memberIds: collectors }, ayse.actor);
};
const reward = (input: Record<string, unknown> = {}) =>
	applied<Reward>(
		k,
		'chores.createReward',
		{ title: 'Cinema trip', points: 20, memberIds: [], ...input },
		ayse.actor,
	);
const tick = async (c: Chore, by: Person) => {
	const result = await applied<MarkDoneResult>(
		k,
		'chores.markDone',
		{ id: c.id, dueDate: c.nextDue },
		by.actor,
	);
	await k.worker.drain();
	return result;
};
const drafts = async (actor = ayse.actor) =>
	(await k.route('core.listDrafts').call({ actor, query: { limit: 50 } })) as {
		id: string;
		actionId: string;
		status: string;
	}[];
const overview = (actor = ayse.actor) =>
	k.route('chores.getPoints').call({ actor }) as Promise<PointsOverview>;
const points = async (member: Person) =>
	(await overview()).collectors.find((c) => c.memberId === member.id)?.points ?? null;
/** Ticks, then approves the waiting points as Ayşe. */
const earn = async (c: Chore) => {
	await tick(c, deniz);
	const [draft] = await drafts();
	await k.runner.approveDraft(draft?.id ?? '', ayse.actor);
};

describe('while points are off', () => {
	it('are off by default and a tick leaves no trace', async () => {
		const c = await chore();
		await tick(c, deniz);
		expect(await overview()).toEqual({ on: false, collectors: [], rewards: [] });
		expect(await drafts()).toEqual([]);
	});

	it('keeps the points, rewards and history when turned off, hiding them', async () => {
		await setUp();
		await earn(await chore());
		expect(await points(deniz)).toBe(5);
		await applied(k, 'chores.setRewardsOn', { on: false }, ayse.actor);
		expect(await overview()).toEqual({ on: false, collectors: [], rewards: [] });
		await applied(k, 'chores.setRewardsOn', { on: true }, ayse.actor);
		expect(await points(deniz)).toBe(5);
	});

	it('refuses to approve what waited while it is off', async () => {
		await setUp();
		await tick(await chore(), deniz);
		await applied(k, 'chores.setRewardsOn', { on: false }, ayse.actor);
		const [draft] = await drafts();
		await expect(k.runner.approveDraft(draft?.id ?? '', ayse.actor)).rejects.toThrow(/rewards_off/);
	});
});

describe('who may set it up', () => {
	it('is for the managers only, and a member who approves cannot switch it', async () => {
		expect(mayCall(k, bora.actor, 'chores.getPointsSettings')).toBe(false);
		expect(mayCall(k, ayse.actor, 'chores.getPointsSettings')).toBe(true);
		const refused = await k.runner
			.invoke('chores.setRewardsOn', { on: true }, bora.actor)
			.catch((e: unknown) => e);
		expect(refused).toBeInstanceOf(Error);
		await expect(
			k.runner.invoke('chores.createReward', { title: 'x', points: 5, memberIds: [] }, deniz.actor),
		).rejects.toThrow();
	});

	it('lists the settings, rewards cheapest first, and archives a reward', async () => {
		await setUp();
		const big = await reward({ title: 'Trip', points: 100 });
		const small = await reward({ title: 'Tablet time', points: 20, memberIds: [deniz.id] });
		const settings = (await k.route('chores.getPointsSettings').call({ actor: ayse.actor })) as {
			on: boolean;
			collectors: string[];
			rewards: Reward[];
			approvers: string[];
		};
		expect(settings.on).toBe(true);
		// Those whose role may approve (admins by default), never the supervised person who collects.
		expect(settings.approvers).toEqual([ayse.id]);
		expect(settings.collectors).toEqual([deniz.id]);
		expect(settings.rewards.map((r) => r.title)).toEqual(['Tablet time', 'Trip']);
		await applied(
			k,
			'chores.updateReward',
			{
				id: big.id,
				reward: { title: 'Big trip', points: 90, memberIds: [], notes: null },
			},
			ayse.actor,
		);
		await applied(k, 'chores.archiveReward', { id: small.id }, ayse.actor);
		expect((await overview()).rewards.map((r) => [r.title, r.points])).toEqual([['Big trip', 90]]);
	});
});

describe('earning points', () => {
	it('waits for approval after a tick, then credits the points', async () => {
		await setUp();
		const c = await chore();
		const result = await tick(c, deniz);
		expect(result.completion).not.toBeNull(); // the chore is done at once
		expect(await points(deniz)).toBe(0);
		const waiting = await drafts();
		expect(waiting.map((d) => d.actionId)).toEqual(['chores.creditPoints']);
		// A member who may approve other suggestions is not offered points, and is refused them.
		expect(await drafts(bora.actor)).toEqual([]);
		await expect(k.runner.approveDraft(waiting[0]?.id ?? '', bora.actor)).rejects.toMatchObject({
			code: 'forbidden',
		});
		await k.runner.approveDraft(waiting[0]?.id ?? '', ayse.actor);
		expect(await points(deniz)).toBe(5);
	});

	it('lets a role that is given the approval decide points', async () => {
		await setUp();
		const role = await applied<{ id: string }>(
			k,
			'core.createRole',
			{ name: 'Grandparent', base: 'member', overrides: { 'chores.rewards.approve': true } },
			ayse.actor,
		);
		const nermin = await person(k, role.id, 'Nermin');
		const c = await chore();
		await tick(c, deniz);
		const [draft] = await drafts(nermin.actor);
		expect(draft?.actionId).toBe('chores.creditPoints');
		await k.runner.approveDraft(draft?.id ?? '', nermin.actor);
		expect(await points(deniz)).toBe(5);
	});

	it('uses the points the chore had when it was ticked', async () => {
		await setUp();
		const c = await chore();
		await tick(c, deniz);
		await applied(k, 'chores.setPoints', { id: c.id, points: 50 }, ayse.actor);
		const [draft] = await drafts();
		await k.runner.approveDraft(draft?.id ?? '', ayse.actor);
		expect(await points(deniz)).toBe(5);
	});

	it('credits at once when someone who approves ticks for a collector', async () => {
		await setUp();
		const c = await chore();
		await tick(c, ayse); // Ayşe ticks Deniz's turn
		expect(await drafts()).toEqual([]);
		expect(await points(deniz)).toBe(5);
	});

	it('keeps points waiting when the tick came through an AI, even once someone who approves allowed it', async () => {
		await setUp();
		const c = await chore();
		const agent = {
			kind: 'ai',
			mode: 'agent',
			source: 'mcp',
			onBehalfOf: ayse.id,
			roleId: 'admin',
		} as never;
		const proposed = await k.runner.invoke(
			'chores.markDone',
			{ id: c.id, dueDate: c.nextDue, memberId: deniz.id },
			agent,
		);
		if (proposed.status !== 'drafted') throw new Error('expected a draft');
		await k.runner.approveDraft(proposed.draftId, ayse.actor);
		await k.worker.drain();
		expect(await points(deniz)).toBe(0);
		const waiting = (await drafts()).filter((d) => d.status === 'pending');
		expect(waiting.map((d) => d.actionId)).toEqual(['chores.creditPoints']);
		await k.runner.approveDraft(waiting[0]?.id ?? '', ayse.actor);
		expect(await points(deniz)).toBe(5);
	});

	it('never lets a collector approve their own points', async () => {
		const role = await applied<{ id: string }>(
			k,
			'core.createRole',
			{ name: 'Approver', base: 'member', overrides: { 'chores.rewards.approve': true } },
			ayse.actor,
		);
		const cem = await person(k, role.id, 'Cem');
		await setUp([cem.id]);
		const c = await chore({ assigneeIds: [cem.id] });
		await tick(c, cem); // Cem may approve, but earns this
		const [draft] = await drafts(ayse.actor);
		expect(draft?.actionId).toBe('chores.creditPoints');
		await expect(k.runner.approveDraft(draft?.id ?? '', cem.actor)).rejects.toThrow();
		await k.runner.approveDraft(draft?.id ?? '', ayse.actor);
		expect(await points(cem)).toBe(5);
	});

	it('gives nothing for a chore without points, or to someone who does not collect', async () => {
		await setUp([ayse.id]);
		await tick(await chore({ points: null }), deniz);
		await tick(await chore({ title: 'Other', assigneeIds: [deniz.id] }), deniz);
		expect(await drafts()).toEqual([]);
	});

	it('withdraws waiting points when the tick is taken back', async () => {
		await setUp();
		const result = await tick(await chore(), deniz);
		await applied(k, 'chores.undoDone', { completionId: result.completion?.id }, deniz.actor);
		const waiting = (await drafts()).filter((d) => d.status === 'pending');
		expect(waiting).toEqual([]);
	});

	it('takes approved points back when the tick is taken back', async () => {
		await setUp();
		const c = await chore();
		const result = await tick(c, deniz);
		const [draft] = await drafts();
		await k.runner.approveDraft(draft?.id ?? '', ayse.actor);
		expect(await points(deniz)).toBe(5);
		await applied(k, 'chores.undoDone', { completionId: result.completion?.id }, deniz.actor);
		expect(await points(deniz)).toBe(0);
		// Taking it back twice changes nothing more.
		await applied(k, 'chores.undoDone', { completionId: result.completion?.id }, deniz.actor);
		expect(await points(deniz)).toBe(0);
	});

	it('credits a completion once', async () => {
		await setUp();
		const result = await tick(await chore(), ayse);
		const input = {
			completionId: result.completion?.id,
			memberId: deniz.id,
			points: 5,
			title: 'x',
		};
		await applied(k, 'chores.creditPoints', input, ayse.actor);
		expect(await points(deniz)).toBe(5);
	});
});

describe('rewards', () => {
	it('is asked for, set aside, then paid on approval', async () => {
		await setUp();
		await earn(await chore({ points: 30 }));
		const r = await reward();
		const asked = await k.runner.invoke(
			'chores.requestReward',
			{ rewardId: r.id, memberId: deniz.id, points: r.points, title: r.title },
			deniz.actor,
		);
		expect(asked.status).toBe('drafted');
		expect(await points(deniz)).toBe(30); // nothing taken before it is decided
		const [draft] = (await drafts()).filter((d) => d.actionId === 'chores.requestReward');
		await k.runner.approveDraft(draft?.id ?? '', ayse.actor);
		expect(await points(deniz)).toBe(10);
	});

	it('is asked for at the reward’s own price, whatever the caller sends', async () => {
		await setUp();
		await earn(await chore({ points: 30 }));
		const r = await reward();
		await k.runner.invoke(
			'chores.requestReward',
			{ rewardId: r.id, memberId: deniz.id, points: 1, title: 'Cheap' },
			deniz.actor,
		);
		const [draft] = (await drafts()).filter((d) => d.actionId === 'chores.requestReward');
		await k.runner.approveDraft(draft?.id ?? '', ayse.actor);
		expect(await points(deniz)).toBe(30 - r.points);
	});

	it('is refused at approval when the points have gone meanwhile', async () => {
		await setUp();
		await earn(await chore({ points: 25 }));
		const r = await reward();
		await k.runner.invoke(
			'chores.requestReward',
			{ rewardId: r.id, memberId: deniz.id, points: 20, title: r.title },
			deniz.actor,
		);
		// Someone else's approval spends them first.
		await applied(
			k,
			'chores.createReward',
			{ title: 'Film', points: 10, memberIds: [] },
			ayse.actor,
		);
		await k.runner.invoke(
			'chores.requestReward',
			{ rewardId: r.id, memberId: deniz.id, points: 20, title: r.title },
			deniz.actor,
		);
		const waiting = (await drafts()).filter((d) => d.actionId === 'chores.requestReward');
		await k.runner.approveDraft(waiting[0]?.id ?? '', ayse.actor);
		await expect(k.runner.approveDraft(waiting[1]?.id ?? '', ayse.actor)).rejects.toThrow(
			/not_enough_points/,
		);
		expect(await points(deniz)).toBe(5);
	});

	it('decides at the saved price when the reward changed or went', async () => {
		await setUp();
		await earn(await chore({ points: 30 }));
		const r = await reward();
		await k.runner.invoke(
			'chores.requestReward',
			{ rewardId: r.id, memberId: deniz.id, points: 20, title: r.title },
			deniz.actor,
		);
		await applied(k, 'chores.archiveReward', { id: r.id }, ayse.actor);
		const [draft] = (await drafts()).filter((d) => d.actionId === 'chores.requestReward');
		await k.runner.approveDraft(draft?.id ?? '', ayse.actor);
		expect(await points(deniz)).toBe(10);
	});

	it('is asked for only by the person themselves', async () => {
		await setUp([deniz.id, bora.id]);
		const r = await reward();
		const asked = await k.runner.invoke(
			'chores.requestReward',
			{ rewardId: r.id, memberId: bora.id, points: 20, title: r.title },
			deniz.actor,
		);
		expect(asked.status).toBe('drafted');
		const [draft] = await drafts();
		await expect(k.runner.approveDraft(draft?.id ?? '', ayse.actor)).rejects.toThrow();
	});

	it('is saved for as a goal, only by a collector and only a reward that is theirs', async () => {
		await setUp();
		const mine = await reward();
		const hers = await reward({ title: 'Book', memberIds: [bora.id] });
		await applied(k, 'chores.setGoal', { rewardId: mine.id }, deniz.actor);
		expect((await overview()).collectors[0]?.goalRewardId).toBe(mine.id);
		await expect(
			k.runner.invoke('chores.setGoal', { rewardId: hers.id }, deniz.actor),
		).rejects.toThrow();
		await expect(
			k.runner.invoke('chores.setGoal', { rewardId: mine.id }, bora.actor),
		).rejects.toThrow();
		await applied(k, 'chores.setGoal', { rewardId: null }, deniz.actor);
		expect((await overview()).collectors[0]?.goalRewardId).toBeNull();
	});
});

describe('history', () => {
	it('shows a person their own and an approver anyone’s, but not another collector', async () => {
		await setUp([deniz.id, bora.id]);
		await earn(await chore());
		const read = (actor: Person['actor'], member: Person) =>
			k
				.route('chores.getPointsHistory')
				.call({ actor, params: { memberId: member.id } }) as Promise<PointsHistory>;
		const own = await read(deniz.actor, deniz);
		expect(own.points).toBe(5);
		expect(own.entries.map((e) => [e.title, e.delta])).toEqual([['Feed the cat', 5]]);
		expect((await read(ayse.actor, deniz)).points).toBe(5);
		await expect(read(deniz.actor, bora)).rejects.toThrow();
	});
});

it('a chore given points still reminds whoever is up', async () => {
	const c = await chore({ startDate: '2026-10-08', points: null });
	// Later than the chore was made, as when someone sets points from the settings page.
	k.clock.set(at(TODAY, '11:00'));
	await applied(k, 'chores.setPoints', { id: c.id, points: 3 }, ayse.actor);
	k.clock.set(at('2026-10-08', '09:00'));
	await k.worker.drain();
	const told = channel.sent.filter((s) => s.message.title.includes('chore_due_title'));
	expect(told.map((s) => s.memberId)).toEqual([deniz.id]);
});
