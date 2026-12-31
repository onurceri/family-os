import { type AppContext, namespaced, useApp } from '@famos/ui/app';
import type en from '../messages/en.json';

export type BatteryT = ReturnType<typeof namespaced<typeof en>>;

/** The battery translator: keys are typed by the English catalog. */
export function useBattery(): { app: AppContext; t: BatteryT } {
	const app = useApp();
	return { app, t: namespaced<typeof en>(app, 'battery') };
}
