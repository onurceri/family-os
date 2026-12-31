import { unwrap } from '@famos/api-client';
import type { BatterySettings } from '../contract/index.js';
import { api } from './api.js';

export const loadSettings = async (): Promise<BatterySettings> =>
	unwrap(await api.GET('/api/v1/battery/settings'));

/** Those who may open the page may change it, so it is applied at once. */
export async function saveSettings(settings: BatterySettings): Promise<void> {
	const result = unwrap(
		await api.POST('/api/v1/actions/battery.updateSettings', { body: settings }),
	);
	if (result.status !== 'applied') throw new Error('The change was not applied');
}
