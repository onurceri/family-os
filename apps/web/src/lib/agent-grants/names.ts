import { contributions } from '#lib/extensions.js';
import { t, tDynamic } from '#lib/i18n.svelte.js';
import type { AgentLevel, GrantArea } from './agent-grants.js';

/** The name a person knows an area by: its extension's menu name, or "My own settings". */
export function areaName(id: string, short = false): string {
	if (id === 'core') return short ? t('mcp_area_core_short') : t('mcp_area_core');
	const key = contributions.extension(id)?.labelKey;
	return key ? tDynamic(key) : id;
}

/** An area's or a part's name ("Lights"), from what the server listed. */
export function grantName(key: string, areas: GrantArea[], short = false): string {
	if (!key.includes('.')) return areaName(key, short);
	const part = areas.flatMap((a) => a.parts).find((p) => p.id === key);
	return part ? tDynamic(part.label) : key;
}

export const levelName = (level: AgentLevel): string => tDynamic(`app:mcp_level_${level}`);
