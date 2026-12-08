import { expect, it } from 'vitest';
import { z } from 'zod';
import { hideFromAi, isHiddenFromAi } from '../src/index.ts';

it('marks a field, and only that one', () => {
	const shown = z.string();
	const field = hideFromAi(z.boolean().default(false));
	expect(isHiddenFromAi(field)).toBe(true);
	expect(isHiddenFromAi(shown)).toBe(false);
	const input = z.object({ shown, field });
	expect(Object.keys(input.shape).filter((k) => isHiddenFromAi(input.shape[k as 'field']))).toEqual(
		['field'],
	);
});
