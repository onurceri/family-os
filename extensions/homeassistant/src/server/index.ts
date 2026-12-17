import { defineExtension } from '@famos/sdk';
import pkg from '../../package.json' with { type: 'json' };
import de from '../messages/de.json' with { type: 'json' };
import en from '../messages/en.json' with { type: 'json' };
import es from '../messages/es.json' with { type: 'json' };
import nl from '../messages/nl.json' with { type: 'json' };
import tr from '../messages/tr.json' with { type: 'json' };
import { getAlarmTries, setAlarm } from './alarm.ts';
import {
	connectionChanged,
	homeassistantAlarm,
	homeassistantAlarmStatus,
	homeassistantClimate,
	homeassistantControl,
	homeassistantManage,
	homeassistantPresence,
	homeassistantView,
	itemsChanged,
	peopleChanged,
	switchesChanged,
	switchFailed,
	valuesChanged,
} from './capabilities.ts';
import {
	check,
	checkJob,
	disconnect,
	getConnection,
	saveConnection,
	testConnection,
} from './connection.ts';
import { getSwitchHistory } from './history.ts';
import {
	addItem,
	listItems,
	moveItem,
	readHome,
	removeItem,
	renameItem,
	setItemControl,
} from './items.ts';
import {
	getNotifyTargets,
	homeassistantChannel,
	setNotifyTarget,
	testNotify,
	testNotifyJob,
} from './notify.ts';
import {
	getMySharing,
	getPresence,
	linkPerson,
	listPeople,
	setMySharing,
	unlinkPerson,
} from './people.ts';
import { migrations } from './store.ts';
import { armAlarm, setClimate, switchItem, switchJob } from './switch.ts';
import { getEntities, getPersons, getValues } from './values.ts';

/**
 * Home Assistant extension: the family's smart home, shown in FamilyOS. It connects with an
 * address and a long-lived access token (sealed) and reads what the family chose to show. It
 * switches only the items the family allowed, for the people allowed to, and only through the
 * services of `CONTROLS`; displays and the AI never switch anything. Who is home is shown only as
 * each person chooses. Members can also be texted in the Home Assistant app, through a notification
 * channel of the extension.
 */
export default defineExtension({
	manifest: pkg.famos,
	messages: { en, tr, de, es, nl },
	migrations,
	actions: [
		check,
		disconnect,
		addItem,
		renameItem,
		removeItem,
		moveItem,
		setItemControl,
		switchItem,
		setClimate,
		setAlarm,
		armAlarm,
		readHome,
		linkPerson,
		unlinkPerson,
		setMySharing,
		setNotifyTarget,
		testNotify,
	],
	jobs: [checkJob, switchJob, testNotifyJob],
	channels: [homeassistantChannel],
	routes: [
		getConnection,
		saveConnection,
		testConnection,
		listItems,
		getValues,
		getEntities,
		getPersons,
		listPeople,
		getMySharing,
		getPresence,
		getNotifyTargets,
		getSwitchHistory,
		getAlarmTries,
	],
	events: [
		connectionChanged,
		itemsChanged,
		peopleChanged,
		valuesChanged,
		switchFailed,
		switchesChanged,
	],
	// What an agent's key may switch, kind by kind; none of it unless a person named it.
	ai: {
		grants: [
			{
				id: 'homeassistant.home',
				label: 'homeassistant:agent_thing_home',
				what: 'homeassistant:agent_thing_home_what',
			},
			{
				id: 'homeassistant.sharing',
				label: 'homeassistant:agent_thing_sharing',
				what: 'homeassistant:agent_thing_sharing_what',
			},
			{
				id: 'homeassistant.setup',
				label: 'homeassistant:agent_thing_setup',
				what: 'homeassistant:agent_thing_setup_what',
				risk: 'high',
			},
			{
				id: 'homeassistant.remove',
				label: 'homeassistant:agent_thing_remove',
				what: 'homeassistant:agent_thing_remove_what',
				risk: 'high',
				removes: true,
			},
			{
				id: 'homeassistant.climate',
				label: 'homeassistant:grant_climate',
				actions: ['homeassistant.setClimate'],
			},
			{
				id: 'homeassistant.light',
				label: 'homeassistant:grant_light',
				actions: ['homeassistant.switch'],
			},
			{
				id: 'homeassistant.switch',
				label: 'homeassistant:grant_switch',
				actions: ['homeassistant.switch'],
			},
			{
				id: 'homeassistant.fan',
				label: 'homeassistant:grant_fan',
				actions: ['homeassistant.switch'],
			},
			{
				id: 'homeassistant.media',
				label: 'homeassistant:grant_media',
				actions: ['homeassistant.switch'],
			},
			{
				id: 'homeassistant.scene',
				label: 'homeassistant:grant_scene',
				actions: ['homeassistant.switch'],
			},
			{
				id: 'homeassistant.vacuum',
				label: 'homeassistant:grant_vacuum',
				actions: ['homeassistant.switch'],
			},
			{
				id: 'homeassistant.alarmArm',
				label: 'homeassistant:grant_alarm_arm',
				risk: 'high',
				actions: ['homeassistant.armAlarm'],
			},
		],
	},
	capabilities: [
		homeassistantView,
		homeassistantPresence,
		homeassistantAlarmStatus,
		homeassistantControl,
		homeassistantClimate,
		homeassistantAlarm,
		homeassistantManage,
	],
});
