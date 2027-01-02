import { defineExtension } from '@famos/sdk';
import pkg from '../../package.json' with { type: 'json' };
import de from '../messages/de.json' with { type: 'json' };
import en from '../messages/en.json' with { type: 'json' };
import es from '../messages/es.json' with { type: 'json' };
import nl from '../messages/nl.json' with { type: 'json' };
import tr from '../messages/tr.json' with { type: 'json' };
import { recordsEdit, recordsPapersView, recordsView } from './capabilities.ts';
import { dueBetween, recordsDigest } from './digest.ts';
import {
	attachDocument,
	detachDocument,
	documentChanged,
	documentsForAgents,
	getDocumentFile,
	listDocuments,
	updateDocument,
} from './documents.ts';
import {
	addObligation,
	aiContext,
	archiveForRecord,
	completeObligation,
	getObligationHistory,
	listObligations,
	listUpcoming,
	obligationChanged,
	removeObligation,
	renameRecord,
	undoCompletion,
	undoCompletionOf,
	upcoming,
	updateObligation,
} from './obligations.ts';
import { obligationDueKind, remindJob } from './reminders.ts';
import { searchIndex } from './search.ts';
import { migrations } from './store.ts';
import { dutyDoneKind, dutyKind } from './understand.ts';

/**
 * Records: obligations (duties that come back, with reminders) and papers for any record a
 * domain extension owns (vehicles, pets, the home). Domains talk to it only through these
 * actions and routes.
 */
export default defineExtension({
	manifest: pkg.famos,
	messages: { en, tr, de, es, nl },
	migrations,
	ai: {
		context: aiContext.id,
		index: searchIndex,
		kinds: [dutyKind, dutyDoneKind],
		grants: [
			{
				id: 'records.duties',
				label: 'records:agent_thing_duties',
				what: 'records:agent_thing_duties_what',
			},
			{
				id: 'records.papers',
				label: 'records:agent_thing_papers',
				what: 'records:agent_thing_papers_what',
				risk: 'high',
			},
			{
				id: 'records.remove',
				label: 'records:agent_thing_remove',
				what: 'records:agent_thing_remove_what',
				risk: 'high',
				removes: true,
			},
		],
	},
	actions: [
		documentsForAgents,
		aiContext,
		upcoming,
		recordsDigest,
		dueBetween,
		addObligation,
		updateObligation,
		completeObligation,
		undoCompletion,
		undoCompletionOf,
		removeObligation,
		archiveForRecord,
		renameRecord,
		attachDocument,
		updateDocument,
		detachDocument,
	],
	routes: [listObligations, getObligationHistory, listUpcoming, listDocuments, getDocumentFile],
	events: [obligationChanged, documentChanged],
	capabilities: [recordsView, recordsEdit, recordsPapersView],
	notifications: [obligationDueKind],
	jobs: [remindJob],
});
