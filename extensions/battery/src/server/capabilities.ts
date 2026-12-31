import { defineCapability, defineEvent } from '@famos/sdk';
import { z } from 'zod';

/**
 * A screen shows the battery level only when an admin ticks this for it. It opens no data of the
 * family: the level is read in the screen's own browser and never reaches the server.
 */
export const batteryView = defineCapability({
	id: 'battery.view',
	label: 'battery:cap_view',
	level: 'view',
});
export const batteryManage = defineCapability({
	id: 'battery.manage',
	label: 'battery:cap_manage',
	level: 'manage',
});

/** Open screens and the settings page read the settings again. */
export const settingsChanged = defineEvent('battery.settings.changed', z.object({}), {
	audience: ['battery.view', 'battery.manage'],
});
