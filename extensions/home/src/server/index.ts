import { defineExtension } from '@famos/sdk';
import pkg from '../../package.json' with { type: 'json' };
import de from '../messages/de.json' with { type: 'json' };
import en from '../messages/en.json' with { type: 'json' };
import es from '../messages/es.json' with { type: 'json' };
import nl from '../messages/nl.json' with { type: 'json' };
import tr from '../messages/tr.json' with { type: 'json' };
import { homeEdit, homeView } from './capabilities.ts';
import { aiContext, aiContextItems } from './context.ts';
import { homeDigest } from './digest.ts';
import { addHome, archiveHome, changeHome, getHome, listHomes, updateHome } from './homes.ts';
import { addItem, archiveItem, getItem, listItems, updateItem } from './items.ts';
import { searchIndex } from './search.ts';
import {
	addService,
	archiveService,
	getService,
	listServices,
	servicesForAgents,
	updateService,
} from './services.ts';
import { homeChanged } from './shared.ts';
import { migrations } from './store.ts';
import { itemKind } from './understand.ts';

/**
 * Home: the household's homes, the things in them with their warranties, the utilities and
 * subscriptions they pay for. Duties (insurance, boiler
 * service, a warranty ending…) and papers (receipts, policies) are kept by `records`, reached
 * only through its actions; the AI learns which homes and things exist through
 * `home.aiContext` and `home.aiContextItems`. Services are not shown to it.
 */
export default defineExtension({
	manifest: pkg.famos,
	messages: { en, tr, de, es, nl },
	migrations,
	recordIds: ['home', 'home_item', 'home_service'],
	ai: {
		context: [aiContext.id, aiContextItems.id],
		index: searchIndex,
		kinds: [itemKind],
		grants: [
			{ id: 'home.things', label: 'home:agent_thing_things', what: 'home:agent_thing_things_what' },
			{
				id: 'home.services',
				label: 'home:agent_thing_services',
				what: 'home:agent_thing_services_what',
			},
			{
				id: 'home.remove',
				label: 'home:agent_thing_remove',
				what: 'home:agent_thing_remove_what',
				risk: 'high',
				removes: true,
			},
		],
	},
	actions: [
		servicesForAgents,
		addHome,
		updateHome,
		changeHome,
		archiveHome,
		addItem,
		updateItem,
		archiveItem,
		addService,
		updateService,
		archiveService,
		aiContext,
		aiContextItems,
		homeDigest,
	],
	routes: [listHomes, getHome, listItems, getItem, listServices, getService],
	events: [homeChanged],
	capabilities: [homeView, homeEdit],
});
