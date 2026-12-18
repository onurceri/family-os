import type { AccessControl, Actor, AnyActionDefinition } from '@famos/sdk';
import { PERSON_ONLY_CAPABILITIES } from './access.ts';
import { namesThing } from './agent-grants.ts';

/**
 * Whether an outside agent's key opens this high-risk thing by name: what only an admin may do
 * is opened to an agent this way alone. A person-only capability never is.
 */
export function openedByName(
	def: AnyActionDefinition,
	actor: Actor,
	highRisk: ReadonlySet<string> = new Set(),
): boolean {
	const thing = def.ai?.thing;
	if (thing === undefined || !highRisk.has(thing)) return false;
	if (def.requires && PERSON_ONLY_CAPABILITIES.has(def.requires)) return false;
	return namesThing(def, actor);
}

/**
 * Whether an AI actor may use an action as a tool. An AI acting for nobody (the
 * Inbox) is judged elsewhere. One acting for a member never exceeds that member:
 * - a read tool needs the action's `requires` through `access.can` (the AI's own limits and the
 *   member's capabilities), or, for a high-risk thing an agent's key names, the member to hold it
 *   (what the admin who made the key manages, such as the AI providers);
 * - a draft tool needs the member to hold `requires`, and to be able to approve the change
 *   (`approval.unless`) or at least propose it (`core.drafts.propose`), like a person.
 */
export function mayUseAsAi(
	access: AccessControl,
	def: AnyActionDefinition,
	actor: Actor,
	highRisk?: ReadonlySet<string>,
): boolean {
	if (actor.kind !== 'ai' || actor.onBehalfOf === undefined) return true;
	if (def.readOnly)
		return (
			def.requires === undefined ||
			access.can(actor, def.requires) ||
			(openedByName(def, actor, highRisk) && access.memberCan(actor, def.requires))
		);
	if (def.requires && !access.memberCan(actor, def.requires)) return false;
	if (typeof def.approval === 'object') {
		return (
			access.memberCan(actor, def.approval.unless) || access.memberCan(actor, 'core.drafts.propose')
		);
	}
	return true;
}
