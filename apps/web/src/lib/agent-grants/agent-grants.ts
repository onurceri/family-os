/**
 * What a new agent key may do, thing by thing (events, shopping, thermostats), as the person picks
 * it. Pure, so the rules the server also checks (a read-only key, high-risk things, short-lived
 * keys) are tested beside it.
 */

export type AgentLevel = 'off' | 'read' | 'propose' | 'direct';

/** A kind of thing a key opens with one level, as the server lists it. */
export interface GrantThing {
	id: string;
	label: string;
	what: string | null;
	risk: 'high' | null;
	/** The area's deleting and removing: one switch, which only ever suggests. */
	removes: boolean;
	/** Granted per input (a kind of thing in the home). */
	part: boolean;
	/** Goes with every key; nothing to choose. */
	always: boolean;
	reads: string[];
	changes: { title: string; direct: boolean }[];
}

export interface GrantArea {
	id: string;
	/** Core's things come in groups (displays, backups), each shown as an area of its own. */
	group: string | null;
	/** Every change in it needs an admin. */
	admin: boolean;
	/** What the family's AI settings allow for the area; `off` closes it to every key. */
	aiAccess: string;
	things: GrantThing[];
}

/** The longest a key that may change a high-risk part (arming the alarm) lasts. */
export const HIGH_RISK_MAX_DAYS = 30;

const RANK: Record<AgentLevel, number> = { off: 0, read: 1, propose: 2, direct: 3 };

/** An area's own key on the page: core's groups are areas of their own. */
export const areaKey = (area: GrantArea): string =>
	area.group ? `${area.id}.${area.group}` : area.id;

/** The things chosen with a level; the delete switch and what goes with every key are apart. */
export const chosenThings = (area: GrantArea): GrantThing[] =>
	area.things.filter((thing) => !thing.removes && !thing.always);

/** The area's delete switch, if it has one. */
export const removesOf = (area: GrantArea): GrantThing | undefined =>
	area.things.find((thing) => thing.removes);

/**
 * The levels a person may pick for a thing, in order. A high-risk thing never goes beyond
 * suggesting; a high-risk part of the home (arming the alarm) may, for a short-lived key.
 */
export function levelsFor(thing: GrantThing, area: GrantArea): AgentLevel[] {
	if (area.aiAccess === 'off') return ['off'];
	const direct = thing.changes.some((c) => c.direct) && (thing.risk !== 'high' || thing.part);
	return [
		'off',
		...(thing.reads.length > 0 ? (['read'] as const) : []),
		...(thing.changes.length > 0 ? (['propose'] as const) : []),
		...(direct ? (['direct'] as const) : []),
	];
}

/** Whether an action listed under a thing is open at its level. */
export const opens = (level: AgentLevel, change: boolean): boolean =>
	RANK[level] >= (change ? RANK.propose : RANK.read);

/** Whether a change listed under a thing applies at once at its level, or waits for a person. */
export const appliesAtOnce = (level: AgentLevel, change: { direct: boolean }): boolean =>
	level === 'direct' && change.direct;

/** A thing's level as it stands in the grants: a level it cannot have reads as off. */
export function levelOf(
	grants: Record<string, AgentLevel>,
	thing: GrantThing,
	area: GrantArea,
): AgentLevel {
	const level = grants[thing.id] ?? 'off';
	return levelsFor(thing, area).includes(level) ? level : 'off';
}

/** Moving a high-risk thing to suggesting or beyond asks the person to confirm first. */
export const needsConfirm = (thing: GrantThing, from: AgentLevel, to: AgentLevel): boolean =>
	(thing.risk === 'high' || thing.removes) && RANK[to] >= RANK.propose && RANK[from] < RANK.propose;

/** How many of an area's choices are on, out of all of them. */
export function areaCount(
	grants: Record<string, AgentLevel>,
	area: GrantArea,
): { on: number; total: number; risky: boolean } {
	const removes = removesOf(area);
	const choices = [...chosenThings(area), ...(removes ? [removes] : [])];
	const levels = choices.map((thing) => ({ thing, level: levelOf(grants, thing, area) }));
	return {
		on: levels.filter((l) => l.level !== 'off').length,
		total: choices.length,
		risky: levels.some(
			(l) => (l.thing.risk === 'high' || l.thing.removes) && RANK[l.level] >= RANK.propose,
		),
	};
}

/** The areas as a read-only key sees them: nothing in them changes. */
export const readOnlyAreas = (areas: GrantArea[]): GrantArea[] =>
	areas
		.map((area) => ({
			...area,
			things: area.things
				.filter((thing) => !thing.removes && !thing.part)
				.map((thing) => ({ ...thing, changes: [] })),
		}))
		.filter((area) => area.things.some((thing) => thing.reads.length > 0));

/**
 * What an app asking for a scope starts with: every everyday thing as far as the scope goes;
 * risky things, deleting and the home's parts stay off until the person opens them.
 */
export function presetFor(areas: GrantArea[], scope: 'read' | 'read_write') {
	const want: AgentLevel = scope === 'read' ? 'read' : 'propose';
	const grants: Record<string, AgentLevel> = {};
	for (const area of areas) {
		if (area.admin) continue;
		for (const thing of chosenThings(area)) {
			if (thing.risk === 'high' || thing.part) continue;
			const levels = levelsFor(thing, area).filter((l) => RANK[l] <= RANK[want]);
			const level = levels.at(-1) ?? 'off';
			if (level !== 'off') grants[thing.id] = level;
		}
	}
	return grants;
}

/** Only what is not off is kept: a thing left out is off. */
export function cleanGrants(grants: Record<string, AgentLevel>): Record<string, AgentLevel> {
	return Object.fromEntries(Object.entries(grants).filter(([, level]) => level !== 'off'));
}

/** The key's scope follows from its grants: it may change things when any thing may. */
export function scopeOf(grants: Record<string, AgentLevel>): 'read' | 'read_write' {
	return Object.values(grants).some((level) => RANK[level] >= RANK.propose) ? 'read_write' : 'read';
}

/** Whether the key may change a high-risk part; then it lasts at most `HIGH_RISK_MAX_DAYS`. */
export function grantsHighRisk(grants: Record<string, AgentLevel>, areas: GrantArea[]): boolean {
	return areas.some((area) =>
		area.things.some(
			(thing) =>
				thing.part && thing.risk === 'high' && RANK[grants[thing.id] ?? 'off'] >= RANK.propose,
		),
	);
}

/** The lifetimes a person may pick for a key with these grants. */
export function daysFor(
	options: readonly number[],
	grants: Record<string, AgentLevel>,
	areas: GrantArea[],
): number[] {
	return grantsHighRisk(grants, areas)
		? options.filter((days) => days <= HIGH_RISK_MAX_DAYS)
		: [...options];
}

/**
 * The areas as an app signing in sees them: its access lasts longer than a high-risk part may
 * (arming the alarm), so those parts are left out; a key made by hand can still open them.
 */
export const withoutShortLived = (areas: GrantArea[]): GrantArea[] =>
	areas.map((area) => ({
		...area,
		things: area.things.filter((thing) => !(thing.part && thing.risk === 'high')),
	}));

/** Whether the key opens anything at all. */
export const opensSomething = (grants: Record<string, AgentLevel>): boolean =>
	Object.keys(cleanGrants(grants)).length > 0;

/** What a key does at each level, for the summary under the choices. */
export function summaryOf(
	grants: Record<string, AgentLevel>,
	areas: GrantArea[],
): { area: GrantArea; thing: GrantThing; level: AgentLevel }[] {
	return areas.flatMap((area) =>
		area.things
			.filter((thing) => !thing.always)
			.map((thing) => ({ area, thing, level: levelOf(grants, thing, area) }))
			.filter((entry) => entry.level !== 'off'),
	);
}

/** What a key opens, the most it may do first. */
export function grantEntries(
	grants: Record<string, AgentLevel>,
): { key: string; level: AgentLevel }[] {
	return Object.entries(cleanGrants(grants))
		.map(([key, level]) => ({ key, level }))
		.sort((a, b) => RANK[b.level] - RANK[a.level]);
}
