/**
 * The drawings of empty pages (`EmptyState`'s `art`), one per area: the object on the sill of the
 * lit window. `generic` is for a page without a drawing of its own.
 */
export const EMPTY_ART_NAMES = [
	'calendar',
	'tasks',
	'shopping',
	'board',
	'chores',
	'vehicles',
	'home',
	'pets',
	'kitchen',
	'assistant',
	'quick-add',
	'devices',
	'plan',
	'bell',
	'memory',
	'plug',
	'photo',
	'lock',
	'cloud',
	'generic',
] as const;

export type EmptyArtName = (typeof EMPTY_ART_NAMES)[number];
