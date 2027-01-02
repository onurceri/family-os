import { contributions, enabledOnly } from './extensions.js';
import { t, tDynamic } from './i18n.svelte.js';

/** What the server itself asks the AI for; extensions name their own in `aiFeatures`. */
const HOST_FEATURES: Record<string, string> = {
	mcp: 'app:mcp_feature_label',
	search: 'app:ai_feature_search',
	'search.index': 'app:ai_feature_search_index',
};

/** The name a person knows an AI task by; its id only when nothing names it. */
export function aiFeatureLabel(id: string): string {
	const key =
		HOST_FEATURES[id] ??
		enabledOnly(contributions.extensions, [])
			.flatMap((e) => e.aiFeatures ?? [])
			.find((f) => f.id === id)?.labelKey;
	return key ? tDynamic(key) : id;
}

/** The name of an area a call looked at: an extension, or the family's own data. */
export function aiAreaLabel(id: string): string {
	if (id === 'core') return t('ai_area_core');
	const key = contributions.extension(id)?.labelKey;
	return key ? tDynamic(key) : id;
}
