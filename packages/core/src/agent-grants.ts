import type { Actor, AgentGrants, AgentLevel, AiScope, AnyActionDefinition } from '@famos/sdk';
import { ownerOf } from './features.ts';

/**
 * What an agent's key allows, per area. A key made before keys chose areas grants every area
 * the same: reading for a read-only key, suggesting for one that may also change things.
 */
export function grantsOf(
	grants: AgentGrants | null | undefined,
	scope: AiScope | undefined,
): AgentGrants | undefined {
	if (grants) return grants;
	if (scope === undefined) return undefined;
	return { '*': scope === 'read' ? 'read' : 'propose' };
}

const RANK: Record<AgentLevel, number> = { off: 0, read: 1, propose: 2, direct: 3 };

/** The higher of two levels. */
export const atLeast = (level: AgentLevel, floor: AgentLevel): boolean =>
	RANK[level] >= RANK[floor];

/**
 * What a key grants this action under: the thing it names (`calendar.events`), or for an action
 * without one its extension's area. Undefined for an action that names a part per input
 * (`ai.grant`, read through the action's own tables): the caller finds the part and passes it.
 */
export function grantKeyOf(def: AnyActionDefinition): string | undefined {
	if (def.ai?.grant) return undefined;
	return def.ai?.thing ?? ownerOf(def.id);
}

/**
 * What the actor's key grants under a key (an area, a thing or a part). An everyday thing
 * (`calendar.events`) left unnamed goes with its area (`calendar`), and that with a key made
 * before keys chose areas (`*`). `byName` keys (a part named per input, a high-risk thing) are
 * granted only by their own name, never by their area or `*`.
 */
export function levelFor(grants: AgentGrants, key: string, byName = false): AgentLevel {
	const own = grants[key];
	if (own !== undefined) return own;
	if (byName) return 'off';
	const dot = key.indexOf('.');
	const area = dot > 0 ? grants[key.slice(0, dot)] : undefined;
	return area ?? grants['*'] ?? 'off';
}

/** Facts about the things keys grant, from the extensions' declarations. */
export interface GrantFacts {
	/** Things and parts a key opens only by name and only to suggest (`risk: 'high'`). */
	highRisk: ReadonlySet<string>;
}

const NO_FACTS: GrantFacts = { highRisk: new Set() };

/**
 * Why the actor's key refuses this call, or null. Without a key (the assistant, Quick add) there
 * is nothing to refuse here. Core's own reads (today's date, one's own suggestions) go with every
 * key that reads anything.
 */
export function grantRefusal(
	def: AnyActionDefinition,
	actor: Actor,
	part?: string | null,
	facts: GrantFacts = NO_FACTS,
): 'area' | 'ai' | null {
	if (actor.kind !== 'ai' || actor.grants === undefined) return null;
	// Core's own reads (today's date, one's own suggestions, search) go with every key; a read of
	// one's settings goes with the thing it belongs to.
	if (
		ownerOf(def.id) === 'core' &&
		def.readOnly &&
		(def.ai?.thing ?? 'core.today') === 'core.today'
	)
		return null;
	const key = part === undefined ? grantKeyOf(def) : part;
	if (key === undefined) return null;
	if (key === null) return 'ai';
	const level = levelFor(actor.grants, key, part !== undefined || facts.highRisk.has(key));
	if (level === 'off') return 'area';
	if (!def.readOnly && !atLeast(level, 'propose')) return 'ai';
	return null;
}

/**
 * Whether the actor's key names this action's thing itself, to at least suggest: what only an
 * admin may do (a critical capability) is opened to an agent this way alone, never by a key's
 * wildcard.
 */
export function namesThing(def: AnyActionDefinition, actor: Actor): boolean {
	if (actor.kind !== 'ai' || actor.mode !== 'agent' || actor.grants === undefined) return false;
	const thing = def.ai?.thing;
	if (thing === undefined) return false;
	const level = actor.grants[thing];
	return level !== undefined && atLeast(level, def.readOnly ? 'read' : 'propose');
}

/**
 * Whether the actor's key applies this change at once instead of suggesting it: the person who
 * made the key chose so for its thing, and the action allows it.
 */
export function appliesDirectly(
	def: AnyActionDefinition,
	actor: Actor,
	part?: string | null,
	facts: GrantFacts = NO_FACTS,
): boolean {
	if (actor.kind !== 'ai' || actor.grants === undefined || def.readOnly) return false;
	if (def.ai?.direct !== true) return false;
	const key = part === undefined ? grantKeyOf(def) : part;
	// A high-risk thing (what admins do) only ever suggests; a high-risk part (arming the alarm)
	// applies at once where the person who made the key chose so, for a short-lived key.
	if (!key || (part === undefined && facts.highRisk.has(key))) return false;
	return levelFor(actor.grants, key, part !== undefined) === 'direct';
}

/**
 * Whether an agent with this actor's key is shown the action at all: its thing is open far
 * enough, and for an area granted in parts, at least one part is.
 */
export function offeredTo(
	def: AnyActionDefinition,
	actor: Actor,
	facts: GrantFacts = NO_FACTS,
): boolean {
	if (def.agent?.never !== undefined) return false;
	if (actor.kind !== 'ai' || actor.grants === undefined) return true;
	if (grantRefusal(def, actor, undefined, facts) !== null) return false;
	if (!def.ai?.grant) return true;
	const needed: AgentLevel = def.readOnly ? 'read' : 'propose';
	const prefix = `${ownerOf(def.id)}.`;
	return Object.entries(actor.grants).some(
		([key, level]) => key.startsWith(prefix) && atLeast(level, needed),
	);
}

/** The longest a key that grants a high-risk part (arming the alarm) may last, in days. */
export const HIGH_RISK_MAX_DAYS = 30;

/**
 * Checks what a person chose for a new key against what its scope allows: a read-only key
 * grants nothing beyond reading, and a key that grants a high-risk part changes nothing for
 * longer than `HIGH_RISK_MAX_DAYS`. Returns the reason it is refused, or null.
 */
export function grantsProblem(
	grants: AgentGrants,
	scope: AiScope,
	highRisk: ReadonlySet<string>,
	days: number,
): string | null {
	for (const [key, level] of Object.entries(grants)) {
		if (key === '*') return 'A key names its areas one by one';
		if (scope === 'read' && atLeast(level, 'propose'))
			return `A read-only key cannot change anything in "${key}"`;
		if (highRisk.has(key) && atLeast(level, 'propose') && days > HIGH_RISK_MAX_DAYS)
			return `A key that may change "${key}" lasts at most ${HIGH_RISK_MAX_DAYS} days`;
	}
	return null;
}
