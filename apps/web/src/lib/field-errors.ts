/**
 * The names of the fields a refused request found wrong, from an API error's `details`: either the
 * list of issues (each with its `path`) or the tree a request's own validation answers with.
 */
export function refusedFields(details: unknown): Set<string> {
	const found = new Set<string>();
	if (Array.isArray(details)) {
		for (const issue of details) {
			const name = (issue as { path?: unknown[] } | null)?.path?.at(-1);
			if (typeof name === 'string') found.add(name);
		}
		return found;
	}
	const walk = (node: unknown) => {
		const properties = (node as { properties?: Record<string, unknown> } | null)?.properties;
		for (const [name, child] of Object.entries(properties ?? {})) {
			if ((child as { errors?: unknown[] } | null)?.errors?.length) found.add(name);
			walk(child);
		}
	};
	walk(details);
	return found;
}
