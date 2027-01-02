import { describe, expect, it } from 'vitest';
import { flipGrant, type GrantCapability } from './role-grants.js';

const cap = (id: string, level: GrantCapability['level'], owner = id.split('.')[0] as string) => ({
	id,
	owner,
	level,
	critical: false,
});
const capabilities = [
	cap('calendar.view', 'view'),
	cap('calendar.edit', 'edit'),
	cap('calendar.manage', 'manage'),
	cap('records.view', 'view'),
	cap('records.papers.view', 'view'),
	cap('assistant.use', 'use'),
	cap('core.members.view', 'view'),
];
const flip = (granted: string[], id: string) =>
	[...flipGrant(new Set(granted), id, capabilities)].toSorted();

describe('flipGrant', () => {
	it('takes changing away with seeing', () => {
		expect(flip(['calendar.view', 'calendar.edit', 'calendar.manage'], 'calendar.view')).toEqual(
			[],
		);
	});
	it('gives seeing with changing', () => {
		expect(flip([], 'calendar.edit')).toEqual(['calendar.edit', 'calendar.view']);
	});
	it('leaves other views and other things alone', () => {
		expect(flip(['records.view', 'records.papers.view'], 'records.view')).toEqual([
			'records.papers.view',
		]);
		expect(flip([], 'assistant.use')).toEqual(['assistant.use']);
		expect(flip(['calendar.view', 'calendar.edit'], 'calendar.edit')).toEqual(['calendar.view']);
	});
});
