export type GrantCapability = {
	id: string;
	owner: string;
	level: 'view' | 'use' | 'edit' | 'manage';
	critical: boolean;
};

/**
 * Flips one capability of a role and keeps an extension's grants usable: changing needs seeing.
 * Without `<id>.view` the extension's other non-view grants go off, and switching one of those on
 * switches `<id>.view` on. Core's capabilities are left as they are switched.
 */
export function flipGrant(
	granted: ReadonlySet<string>,
	id: string,
	capabilities: readonly GrantCapability[],
): Set<string> {
	const next = new Set(granted);
	const on = !next.delete(id);
	if (on) next.add(id);
	const flipped = capabilities.find((c) => c.id === id);
	if (!flipped || flipped.owner === 'core') return next;
	const view = `${flipped.owner}.view`;
	if (on && flipped.level !== 'view' && capabilities.some((c) => c.id === view)) next.add(view);
	if (!on && id === view)
		for (const c of capabilities)
			if (c.owner === flipped.owner && c.level !== 'view' && !c.critical) next.delete(c.id);
	return next;
}
