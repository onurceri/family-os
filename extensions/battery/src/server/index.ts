import { defineExtension } from '@famos/sdk';
import pkg from '../../package.json' with { type: 'json' };
import de from '../messages/de.json' with { type: 'json' };
import en from '../messages/en.json' with { type: 'json' };
import es from '../messages/es.json' with { type: 'json' };
import nl from '../messages/nl.json' with { type: 'json' };
import tr from '../messages/tr.json' with { type: 'json' };
import { batteryManage, batteryView, settingsChanged } from './capabilities.ts';
import { getSettings, updateSettings } from './settings.ts';
import { migrations } from './store.ts';

/**
 * Battery level of a wall tablet on its family display. The browser reads the level; the server
 * only keeps where screens show it.
 */
export default defineExtension({
	manifest: pkg.famos,
	messages: { en, tr, de, es, nl },
	migrations,
	actions: [updateSettings],
	routes: [getSettings],
	events: [settingsChanged],
	// What an agent's key may open.
	ai: {
		grants: [
			{
				id: 'battery.display',
				label: 'battery:agent_thing_display',
				what: 'battery:agent_thing_display_what',
			},
		],
	},
	capabilities: [batteryView, batteryManage],
});
