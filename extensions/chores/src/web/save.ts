import type { Chore, UpdateChoreInput } from '../contract/index.js';
import {
	type ChoreFormValue,
	fromChore,
	fromThisTurnOn,
	onlyThisTurn,
	pointsOf,
	toDetails,
} from './form.js';

// Free of the app's modules, so a test reads it without them.
export type Outcome = 'applied' | 'drafted' | 'queued';

export interface SaveCalls {
	updateChore(
		input: UpdateChoreInput,
		version?: number,
	): Promise<{ outcome: Outcome; chore: Chore | null }>;
	setAssignees(id: string, memberIds: string[]): Promise<{ outcome: Outcome; chore: Chore | null }>;
	setPoints(id: string, points: number | null): Promise<Outcome>;
}

/**
 * Saves the form of a saved chore, one action after the other. `saved` hears of the chore and the
 * form as they are after every step that changed it, so that saving again after a later step
 * failed goes on from there instead of being refused as changed by someone else.
 */
export async function saveChanges(
	calls: SaveCalls,
	original: Chore,
	form: ChoreFormValue,
	{ scope, today, pointsOn }: { scope?: 'this' | 'following'; today: string; pointsOn: boolean },
	saved: (chore: Chore, form: ChoreFormValue) => void,
): Promise<Outcome> {
	const before = fromChore(original);
	const change =
		scope === 'this'
			? onlyThisTurn(before, form, today)
			: { chore: scope ? fromThisTurnOn(before, form, today) : toDetails(form) };
	const update = await calls.updateChore({ id: original.id, ...change }, original.version);
	let outcome = update.outcome;
	let chore = original;
	// The people and points typed are still to be saved.
	let typed = form;
	if (update.chore) {
		chore = update.chore;
		typed = { ...fromChore(chore), assigneeIds: form.assigneeIds, points: form.points };
		saved(chore, typed);
	}
	if (form.assigneeIds.join() !== original.assigneeIds.join()) {
		const people = await calls.setAssignees(original.id, form.assigneeIds);
		outcome = people.outcome;
		if (people.chore) {
			chore = people.chore;
			saved(chore, typed);
		}
	}
	if (pointsOn && (pointsOf(form) ?? null) !== (original.points || null))
		outcome = await calls.setPoints(original.id, pointsOf(form));
	return outcome;
}
