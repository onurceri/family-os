import { defineExtension } from '@famos/sdk';
import pkg from '../../package.json' with { type: 'json' };
import de from '../messages/de.json' with { type: 'json' };
import en from '../messages/en.json' with { type: 'json' };
import es from '../messages/es.json' with { type: 'json' };
import nl from '../messages/nl.json' with { type: 'json' };
import tr from '../messages/tr.json' with { type: 'json' };
import { boardChanged, boardManage, boardPost, boardView, postedKind } from './capabilities.ts';
import {
	aiListNotes,
	boardDigest,
	cleanupJob,
	deleteFileJob,
	editNote,
	getNotePhoto,
	getNotes,
	markNotesSeen,
	moveNote,
	pinNote,
	postNote,
	removeNote,
	scheduleCleanup,
	setNotePhoto,
	uploadNotePhoto,
} from './notes.ts';
import { migrations } from './store.ts';
import { noteKind } from './understand.ts';

/**
 * The family board: short notes for everyone, on papers, with an optional photo, an
 * end date and a pin. No replies; the only reaction is "seen". Notes that ended are hidden at
 * once and deleted, with their photos, 30 days later by a daily job.
 */
export default defineExtension({
	manifest: pkg.famos,
	messages: { en, tr, de, es, nl },
	migrations,
	ai: {
		kinds: [noteKind],
		grants: [
			{ id: 'board.notes', label: 'board:agent_thing_notes', what: 'board:agent_thing_notes_what' },
			{
				id: 'board.remove',
				label: 'board:agent_thing_remove',
				what: 'board:agent_thing_remove_what',
				risk: 'high',
				removes: true,
			},
		],
	},
	actions: [
		postNote,
		editNote,
		removeNote,
		pinNote,
		moveNote,
		markNotesSeen,
		setNotePhoto,
		aiListNotes,
		boardDigest,
	],
	routes: [getNotes, getNotePhoto, uploadNotePhoto],
	jobs: [deleteFileJob, cleanupJob],
	events: [boardChanged],
	capabilities: [boardView, boardPost, boardManage],
	notifications: [postedKind],
	async register(ctx) {
		await scheduleCleanup(ctx);
	},
});
