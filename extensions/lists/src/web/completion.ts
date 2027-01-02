import type { Task } from '../contract/index.js';

/** A task after completing it, with the completion made; none when nothing changed. */
type Ticked = Task & { completionId?: string | null };

/** What a tick on a task came to, for what the screen says about it. */
export type Completion =
	| { kind: 'queued' }
	| { kind: 'drafted' }
	/** It was already done (this screen had not heard): nothing changed, so nothing to undo. */
	| { kind: 'already'; by: string | null }
	| { kind: 'done'; completionId: string; next: string | null };

export function completionOf(after: Ticked | 'queued' | null): Completion {
	if (after === 'queued') return { kind: 'queued' };
	if (after === null) return { kind: 'drafted' };
	// Without a completion of its own, Undo would take back somebody else's.
	if (!after.completionId) return { kind: 'already', by: after.doneBy };
	return {
		kind: 'done',
		completionId: after.completionId,
		next: after.doneAt === null ? after.dueDate : null,
	};
}
