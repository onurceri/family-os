/**
 * What "Add a screen" and a screen's panel offer a display, as plain data so it is tested without
 * a browser.
 */

/** A web contribution, as far as a display's permissions are concerned. */
export interface DisplayContribution {
	slot: string;
	requires?: string;
}

/** The slots a display renders, and so the permissions they need are worth offering. */
const DISPLAY_SLOTS = new Set([
	'display.widget',
	'display.status',
	'display.corner',
	'display.ambient',
	'display.page',
]);

/** Slots whose permission a new screen starts without: not part of the day it shows. */
const OPT_IN_SLOTS = new Set(['display.status', 'display.corner']);

/**
 * The permissions a display can use (`offered`), and those a new screen starts without
 * (`optIn`): a permission only a status pill or a corner mark needs. A pill tells passers-by about
 * the household's waiting work, a corner mark about the screen's own device, neither about the
 * day, so each is the admin's choice to add, like names and colours; everything that makes up the
 * day starts ticked.
 */
export function displayOptions(
	familyMode: readonly string[],
	contributions: readonly DisplayContribution[],
): { offered: Set<string>; optIn: Set<string> } {
	const shown = contributions.filter((c) => DISPLAY_SLOTS.has(c.slot) && c.requires);
	const forTheDay = new Set([
		...familyMode,
		...shown.flatMap((c) => (OPT_IN_SLOTS.has(c.slot) ? [] : [c.requires as string])),
	]);
	const offered = new Set([...forTheDay, ...shown.map((c) => c.requires as string)]);
	return { offered, optIn: new Set([...offered].filter((id) => !forTheDay.has(id))) };
}

/** What a new screen starts with: every offered permission but the opt-in ones. */
export function initialGrant(
	options: readonly { id: string }[],
	optIn: ReadonlySet<string>,
): string[] {
	return options.map((o) => o.id).filter((id) => !optIn.has(id));
}

/**
 * The permissions that only mean something with names shown: a word about each person (who is
 * home) is read only when the display shows names, so ticking one without names shows nothing.
 */
export function needingNames(facets: readonly { kind: string; requires?: string }[]): Set<string> {
	return new Set(
		facets.flatMap((f) => (f.kind === 'memberStatus' && f.requires ? [f.requires] : [])),
	);
}

/** The ticked permissions that are wasted while names are off, in the order ticked. */
export function wastedWithoutNames(
	ticked: readonly string[],
	needing: ReadonlySet<string>,
	showNames: boolean,
): string[] {
	return showNames ? [] : ticked.filter((id) => needing.has(id));
}

/**
 * A new screen's ticks as names are switched: what needs names is unticked while they are off and
 * ticked (where offered) once they are on, so the form never starts with a warning.
 */
export function grantForNames(
	ticked: readonly string[],
	needing: ReadonlySet<string>,
	offered: readonly { id: string }[],
	showNames: boolean,
): string[] {
	const rest = ticked.filter((id) => !needing.has(id));
	return showNames ? [...rest, ...offered.map((o) => o.id).filter((id) => needing.has(id))] : rest;
}

/** The words of each group of Today's blocks a display may have no room for. */
const LEFT_OUT_GROUPS = {
	family: 'devices_left_out_family',
	chores: 'devices_left_out_chores',
	extras: 'devices_left_out_extras',
	photo: 'devices_left_out_photo',
} as const;

/** A part a display had no room for: a group (by its words) or a widget (by its own name). */
export type LeftOutName =
	| { key: (typeof LEFT_OUT_GROUPS)[keyof typeof LEFT_OUT_GROUPS] }
	| { id: string; labelKey?: string };

/**
 * How to name what a display said it had no room for: a group of Today's blocks by its words, a
 * widget by its contribution's `labelKey` (a widget no longer installed by its id).
 */
export function leftOutNames(
	leftOut: readonly string[],
	contributions: readonly (DisplayContribution & { id: string; labelKey?: string })[],
): LeftOutName[] {
	return leftOut.map((part) => {
		if (Object.hasOwn(LEFT_OUT_GROUPS, part))
			return { key: LEFT_OUT_GROUPS[part as keyof typeof LEFT_OUT_GROUPS] };
		const widget = contributions.find((c) => c.slot === 'display.widget' && c.id === part);
		return widget?.labelKey ? { id: part, labelKey: widget.labelKey } : { id: part };
	});
}
