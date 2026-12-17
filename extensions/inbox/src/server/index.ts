import { defineExtension } from '@famos/sdk';
import pkg from '../../package.json' with { type: 'json' };
import de from '../messages/de.json' with { type: 'json' };
import en from '../messages/en.json' with { type: 'json' };
import es from '../messages/es.json' with { type: 'json' };
import nl from '../messages/nl.json' with { type: 'json' };
import tr from '../messages/tr.json' with { type: 'json' };
import {
	addItem,
	createItem,
	dismissItem,
	fileItem,
	getItemFile,
	inboxShare,
	itemChanged,
	itemsForAgents,
	listItems,
	retryItem,
	shareTarget,
} from './items.ts';
import { itemReady, processItem } from './process.ts';
import { removeFilesJob } from './purge.ts';
import { searchIndex } from './search.ts';
import { migrations } from './store.ts';
import { scheduleSweep, sweepJob } from './sweep.ts';

/** Family Inbox: shared things become AI-proposed drafts that someone approves. */
export default defineExtension({
	manifest: pkg.famos,
	messages: { en, tr, de, es, nl },
	migrations,
	ai: {
		index: searchIndex,
		grants: [
			{ id: 'inbox.items', label: 'inbox:agent_thing_items', what: 'inbox:agent_thing_items_what' },
		],
	},
	actions: [addItem, retryItem, dismissItem, fileItem, itemsForAgents],
	routes: [createItem, listItems, getItemFile],
	jobs: [processItem, sweepJob, removeFilesJob],
	async register(ctx) {
		await scheduleSweep(ctx);
	},
	notifications: [itemReady],
	events: [itemChanged],
	capabilities: [inboxShare],
	shareTarget,
});
