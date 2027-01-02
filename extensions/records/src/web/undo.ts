import type { z } from 'zod';
import type { CompletionBeforeSchema } from '../contract/index.js';

/** What `records.undoCompletion` takes. */
export type UndoCompletionInput = z.input<typeof CompletionBeforeSchema> & { id: string };

/** The undo of a completion, from what completing answered; null when it changed nothing. */
export function completionUndo(completed: {
	id: string;
	before: z.input<typeof CompletionBeforeSchema> | null;
}): UndoCompletionInput | null {
	return completed.before ? { id: completed.id, ...completed.before } : null;
}
