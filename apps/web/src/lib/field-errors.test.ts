import { describe, expect, it } from 'vitest';
import { refusedFields } from './field-errors.js';

describe('refusedFields', () => {
	it('reads a list of issues', () => {
		expect([...refusedFields([{ path: ['url'], message: 'x' }])]).toEqual(['url']);
	});
	it('reads the tree of a request validation', () => {
		const details = {
			errors: [],
			properties: { config: { errors: [], properties: { url: { errors: ['bad'] } } } },
		};
		expect([...refusedFields(details)]).toEqual(['url']);
		expect([...refusedFields(undefined)]).toEqual([]);
	});
});
