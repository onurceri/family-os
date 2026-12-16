import { defineCapability, defineEvent } from '@famos/sdk';
import {
	connectionChangedPayload,
	itemsChangedPayload,
	peopleChangedPayload,
	switchesChangedPayload,
	switchFailedPayload,
	valuesChangedPayload,
} from '../contract/index.ts';

/** What the family chose to show from Home Assistant. */
export const homeassistantView = defineCapability({
	id: 'homeassistant.view',
	label: 'homeassistant:cap_view',
	level: 'view',
});
/**
 * Who is home: what each linked person chose to show about themselves. A family decides in Roles
 * who sees it; a display shows it only when granted it, and only of those who chose to.
 */
export const homeassistantPresence = defineCapability({
	id: 'homeassistant.presence',
	label: 'homeassistant:cap_presence',
	level: 'view',
});
/**
 * Whether the alarm is on. An alarm's state tells whether the home is empty, so guests do not see
 * it at first, and a family display shows it only when an admin ticks it for that screen.
 */
export const homeassistantAlarmStatus = defineCapability({
	id: 'homeassistant.alarmStatus',
	label: 'homeassistant:cap_alarm_status',
	level: 'view',
	defaults: { admin: true, member: true, supervised: true, guest: false },
});
/** Connecting, changing and disconnecting: the token is a credential of the whole home. */
export const homeassistantManage = defineCapability({
	id: 'homeassistant.manage',
	label: 'homeassistant:cap_manage',
	level: 'manage',
});

/** The connection was made, changed, checked or removed (the settings page reloads). */
export const connectionChanged = defineEvent(
	'homeassistant.connection.changed',
	connectionChangedPayload,
	{ audience: 'homeassistant.manage' },
);

/** What the family shows from Home Assistant was added to, renamed, moved or removed. */
export const itemsChanged = defineEvent('homeassistant.items.changed', itemsChangedPayload, {
	audience: 'homeassistant.view',
});

/**
 * Switching what the family allowed (lights, locks, covers, scenes) through Home Assistant. A
 * family decides in Roles who may; admins only at first, since a lock or a garage door may be
 * among them. Displays and the AI never hold it.
 */
export const homeassistantControl = defineCapability({
	id: 'homeassistant.control',
	label: 'homeassistant:cap_control',
	level: 'use',
	defaults: { admin: true, member: false, supervised: false, guest: false },
});

/**
 * Setting the thermostats the family allowed: their mode, target and preset, within the range the
 * family set for each. Admins and members at first; children only when a family gives it in
 * Roles. Displays and the AI never hold it.
 */
export const homeassistantClimate = defineCapability({
	id: 'homeassistant.climate',
	label: 'homeassistant:cap_climate',
	level: 'use',
	defaults: { admin: true, member: true, supervised: false, guest: false },
});

/**
 * Arming and disarming the alarm panels the family allowed, with the alarm's code each time. Only
 * admins at first: an alarm guards the whole home. Displays, the AI and connected apps never do it.
 */
export const homeassistantAlarm = defineCapability({
	id: 'homeassistant.alarm',
	label: 'homeassistant:cap_alarm',
	level: 'use',
	defaults: { admin: true, member: false, supervised: false, guest: false },
});

/** Something was switched: Today and the settings page read the values again. */
export const valuesChanged = defineEvent('homeassistant.values.changed', valuesChangedPayload, {
	audience: 'homeassistant.view',
});

/** Something was switched, or could not be: the history reads again. */
export const switchesChanged = defineEvent(
	'homeassistant.switches.changed',
	switchesChangedPayload,
	{ audience: 'homeassistant.view' },
);

/**
 * A switch could not be done; sent only to the person who asked for it, who may have asked
 * through either permission (switching, or setting a thermostat).
 */
export const switchFailed = defineEvent('homeassistant.switch.failed', switchFailedPayload, {
	audience: 'homeassistant.view',
});

/** A person was linked or unlinked, or changed what they show (pages and Today reload). */
export const peopleChanged = defineEvent('homeassistant.people.changed', peopleChangedPayload, {
	audience: 'homeassistant.presence',
});
