import { describe, expect, it } from 'vitest';
import type { Task } from '../src/contract/index.ts';
import { completionOf } from '../src/web/completion.ts';

const after = (over: Partial<Task> & { completionId: string | null }) =>
	({ doneAt: 1, doneBy: 'mem_murat', dueDate: '2026-10-06', ...over }) as Task & {
		completionId: string | null;
	};

describe('completionOf', () => {
	it('offers no undo for a task somebody else had already completed', () => {
		expect(completionOf(after({ completionId: null }))).toEqual({
			kind: 'already',
			by: 'mem_murat',
		});
	});

	it('names the completion to undo, and the next date of a repeating task', () => {
		expect(completionOf(after({ completionId: 'task_done_1' }))).toEqual({
			kind: 'done',
			completionId: 'task_done_1',
			next: null,
		});
		expect(completionOf(after({ completionId: 'task_done_1', doneAt: null }))).toMatchObject({
			next: '2026-10-06',
		});
	});

	it('knows a change kept on the device and one sent for approval', () => {
		expect(completionOf('queued')).toEqual({ kind: 'queued' });
		expect(completionOf(null)).toEqual({ kind: 'drafted' });
	});
});
