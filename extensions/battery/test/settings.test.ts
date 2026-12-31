import type { Actor } from '@famos/sdk';
import { createTestKernel, type TestKernel } from '@famos/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/contract/index.ts';
import battery from '../src/server/index.ts';
import { shownOn } from '../src/web/shown.ts';

let k: TestKernel;
let admin: Actor;

beforeEach(async () => {
	k = await createTestKernel({ extensions: [battery] });
	admin = (await k.member('admin')).actor;
});
afterEach(() => k.close());

const read = () => k.route('battery.getSettings').call({ actor: admin });
const all = { pages: false, slideshow: false, asleep: true };
const display = {
	kind: 'display' as const,
	deviceId: 'device_00000000-0000-7000-8000-000000000001',
	capabilities: ['battery.view'],
	showNames: false,
};

describe('where screens show the battery level', () => {
	it('starts on pages and the slideshow, never over the dark screen', async () => {
		expect(await read()).toEqual({ pages: true, slideshow: true, asleep: false });
		expect(shownOn('today', DEFAULT_SETTINGS)).toBe(true);
		expect(shownOn('page', DEFAULT_SETTINGS)).toBe(true);
		expect(shownOn('slideshow', DEFAULT_SETTINGS)).toBe(true);
		expect(shownOn('asleep', DEFAULT_SETTINGS)).toBe(false);
		// Today shows it whatever is chosen.
		expect(shownOn('today', all)).toBe(true);
		expect(shownOn('page', all)).toBe(false);
		expect(shownOn('slideshow', all)).toBe(false);
		expect(shownOn('asleep', all)).toBe(true);
	});

	it('is saved by an admin, tells open screens, and can be taken back', async () => {
		const heard: string[] = [];
		k.bus.onAny((name) => void heard.push(name));
		const result = await k.runner.invoke('battery.updateSettings', all, admin);
		expect(result).toMatchObject({
			status: 'applied',
			output: { ...all, before: DEFAULT_SETTINGS },
		});
		expect(await read()).toEqual(all);
		expect(heard).toContain('battery.settings.changed');

		await k.runner.invoke('battery.updateSettings', DEFAULT_SETTINGS, admin);
		expect(await read()).toEqual(DEFAULT_SETTINGS);
	});

	it('is changed only by who manages it, and only as a whole', async () => {
		const { actor: kid } = await k.member('member');
		await expect(k.runner.invoke('battery.updateSettings', all, kid)).rejects.toMatchObject({
			code: 'forbidden',
		});
		await expect(k.runner.invoke('battery.updateSettings', all, display)).rejects.toBeDefined();
		await expect(
			k.runner.invoke('battery.updateSettings', { asleep: true }, admin),
		).rejects.toBeDefined();
		expect(await read()).toEqual(DEFAULT_SETTINGS);
		// A screen with the permission may read them, one without may not.
		expect(k.access.can(display, 'battery.view')).toBe(true);
		expect(k.access.can({ ...display, capabilities: [] }, 'battery.view')).toBe(false);
		expect(k.access.can(display, 'battery.manage')).toBe(false);
	});

	it('is only a suggestion from an agent until someone approves it', async () => {
		const proposed = await k.runner.invoke('battery.updateSettings', all, {
			kind: 'ai',
			mode: 'agent',
			source: 'mcp',
		});
		if (proposed.status !== 'drafted') throw new Error('expected a draft');
		expect(await read()).toEqual(DEFAULT_SETTINGS);
		await k.runner.approveDraft(proposed.draftId, admin);
		expect(await read()).toEqual(all);
	});
});
