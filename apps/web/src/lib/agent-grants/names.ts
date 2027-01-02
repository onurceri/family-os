import { contributions } from '#lib/extensions.js';
import { t, tDynamic } from '#lib/i18n.svelte.js';
import type { AgentLevel, GrantArea } from './agent-grants.js';

/** The name a person knows an area by: its extension's menu name, or a group of core's. */
export function areaName(id: string, group: string | null = null): string {
	if (id === 'core') return group ? tDynamic(`app:agent_group_${group}`) : t('mcp_area_core');
	const key = contributions.extension(id)?.labelKey;
	return key ? tDynamic(key) : id;
}

/**
 * What a key's grant names, as a person reads it: "Calendar: Events". A key made before keys
 * chose things names a whole area ("Calendar").
 */
export function grantName(key: string, areas: GrantArea[]): string {
	for (const area of areas) {
		const thing = area.things.find((th) => th.id === key);
		if (!thing) continue;
		const name = areaName(area.id, area.group);
		const label = tDynamic(thing.label);
		// Said once when the thing is called like its area.
		return label === name ? name : `${name}: ${label}`;
	}
	// A key made before keys chose areas grants every area at once.
	if (key === '*') return t('mcp_grant_every_area');
	if (!key.includes('.')) return areaName(key);
	return key;
}

export const levelName = (level: AgentLevel): string => tDynamic(`app:mcp_level_${level}`);
