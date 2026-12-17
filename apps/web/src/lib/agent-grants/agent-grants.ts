/**
 * What a new agent key may do, area by area, as the person picks it in the key's panel. Pure, so
 * the rules the server also checks (a read-only key, high-risk parts) are tested beside it.
 */

export type AgentLevel = 'off' | 'read' | 'propose' | 'direct';

export interface GrantPart {
	id: string;
	label: string;
	risk: 'high' | null;
}

export interface GrantArea {
	id: string;
	reads: boolean;
	changes: boolean;
	direct: boolean;
	/** What the family's AI settings allow for the area; `off` closes it to every key. */
	aiAccess: string;
	parts: GrantPart[];
}

/** The longest a key that may change a high-risk part (arming the alarm) lasts. */
export const HIGH_RISK_MAX_DAYS = 30;

const RANK: Record<AgentLevel, number> = { off: 0, read: 1, propose: 2, direct: 3 };

/** The levels a person may pick for an area, in order. */
export function levelsFor(area: GrantArea): AgentLevel[] {
	if (area.aiAccess === 'off') return ['off'];
	return [
		'off',
		...(area.reads || area.changes ? (['read'] as const) : []),
		...(area.changes ? (['propose'] as const) : []),
		...(area.changes && area.direct ? (['direct'] as const) : []),
	];
}

/** The levels for a part of an area (a kind of thing in the home): it is changed or left alone. */
export const PART_LEVELS: AgentLevel[] = ['off', 'propose', 'direct'];

/** Only what is not off is kept: an area left out is off. */
export function cleanGrants(grants: Record<string, AgentLevel>): Record<string, AgentLevel> {
	return Object.fromEntries(Object.entries(grants).filter(([, level]) => level !== 'off'));
}

/** The key's scope follows from its grants: it may change things when any area may. */
export function scopeOf(grants: Record<string, AgentLevel>): 'read' | 'read_write' {
	return Object.values(grants).some((level) => RANK[level] >= RANK.propose) ? 'read_write' : 'read';
}

/** Whether the key may change a high-risk part; then it lasts at most `HIGH_RISK_MAX_DAYS`. */
export function grantsHighRisk(grants: Record<string, AgentLevel>, areas: GrantArea[]): boolean {
	return areas.some((area) =>
		area.parts.some(
			(part) => part.risk === 'high' && RANK[grants[part.id] ?? 'off'] >= RANK.propose,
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

/** Whether the key opens anything at all. */
export const opensSomething = (grants: Record<string, AgentLevel>): boolean =>
	Object.keys(cleanGrants(grants)).length > 0;

/** Every open area the app may read is read at least; what was opened further stays. */
export function readEverything(
	grants: Record<string, AgentLevel>,
	areas: GrantArea[],
): Record<string, AgentLevel> {
	const next = { ...grants };
	for (const area of areas) {
		if (!levelsFor(area).includes('read')) continue;
		if (RANK[next[area.id] ?? 'off'] < RANK.read) next[area.id] = 'read';
	}
	return next;
}

/** What a key opens, the most it may do first: areas, then the parts of an area. */
export function grantEntries(
	grants: Record<string, AgentLevel>,
): { key: string; level: AgentLevel; part: boolean }[] {
	return Object.entries(cleanGrants(grants))
		.map(([key, level]) => ({ key, level, part: key.includes('.') }))
		.sort((a, b) => Number(a.part) - Number(b.part) || RANK[b.level] - RANK[a.level] || 0);
}
