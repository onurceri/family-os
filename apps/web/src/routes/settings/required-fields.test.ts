import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('.', import.meta.url));

describe('settings forms', () => {
	// Save stays enabled and the empty field gives its reason, never a greyed-out button.
	it('never greys Save out because a field is empty', () => {
		const grey = readdirSync(root, { recursive: true, encoding: 'utf8' })
			.filter((file) => file.endsWith('.svelte'))
			.filter((file) =>
				/saveDisabled=\{[^}]*(![\w?.]+\.trim\(\)|!new[A-Z]\w*)/.test(
					readFileSync(join(root, file), 'utf8'),
				),
			);
		expect(grey).toEqual([]);
	});
});
