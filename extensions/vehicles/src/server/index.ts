import { defineExtension } from '@famos/sdk';
import pkg from '../../package.json' with { type: 'json' };
import de from '../messages/de.json' with { type: 'json' };
import en from '../messages/en.json' with { type: 'json' };
import es from '../messages/es.json' with { type: 'json' };
import nl from '../messages/nl.json' with { type: 'json' };
import tr from '../messages/tr.json' with { type: 'json' };
import { vehiclesEdit, vehiclesView } from './capabilities.ts';
import { vehiclesDigest } from './digest.ts';
import { migrations } from './store.ts';
import { logKind } from './understand.ts';
import {
	addLog,
	addVehicle,
	aiContext,
	archiveVehicle,
	changeVehicle,
	getVehicle,
	listLogs,
	listVehicles,
	logsForAgents,
	removeLog,
	updateVehicle,
	vehicleChanged,
} from './vehicles.ts';

/**
 * Vehicles: the household's cars with a service and repair log. Their duties (insurance,
 * inspection, tax…) and papers are kept by `records`, reached only through its actions.
 * The AI learns which vehicles exist through `vehicles.aiContext`.
 */
export default defineExtension({
	manifest: pkg.famos,
	messages: { en, tr, de, es, nl },
	migrations,
	recordIds: ['vehicle'],
	ai: {
		context: aiContext.id,
		kinds: [logKind],
		grants: [
			{
				id: 'vehicles.vehicles',
				label: 'vehicles:agent_thing_vehicles',
				what: 'vehicles:agent_thing_vehicles_what',
			},
			{
				id: 'vehicles.log',
				label: 'vehicles:agent_thing_log',
				what: 'vehicles:agent_thing_log_what',
			},
			{
				id: 'vehicles.remove',
				label: 'vehicles:agent_thing_remove',
				what: 'vehicles:agent_thing_remove_what',
				risk: 'high',
				removes: true,
			},
		],
	},
	actions: [
		logsForAgents,
		addVehicle,
		updateVehicle,
		changeVehicle,
		archiveVehicle,
		addLog,
		removeLog,
		aiContext,
		vehiclesDigest,
	],
	routes: [listVehicles, getVehicle, listLogs],
	events: [vehicleChanged],
	capabilities: [vehiclesView, vehiclesEdit],
});
