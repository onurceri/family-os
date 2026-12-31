/**
 * The battery of the device a screen runs on, from the browser's Battery Status API. Only some
 * browsers have it (Chrome, Android WebView), and only over https; anywhere else there is simply
 * no state. The level is read and shown here and goes nowhere else.
 */
export type BatteryState = { percent: number; charging: boolean };

/** At this level and below, a screen that is not charging needs its charger. */
export const LOW_PERCENT = 20;

/** Whether somebody should plug the screen in: low, and not charging. */
export function needsCharger(state: BatteryState): boolean {
	return !state.charging && state.percent <= LOW_PERCENT;
}

/** What we use of the browser's `BatteryManager`. */
export type Battery = EventTarget & { level: number; charging: boolean };
export type BatterySource = { getBattery?: () => Promise<Battery> };

const EVENTS = ['levelchange', 'chargingchange'];

/** The level as whole percent; null when the browser reports no usable level. */
export function batteryState(battery: Pick<Battery, 'level' | 'charging'>): BatteryState | null {
	if (!Number.isFinite(battery.level)) return null;
	const percent = Math.round(Math.min(Math.max(battery.level, 0), 1) * 100);
	return { percent, charging: battery.charging === true };
}

/**
 * Tells `onState` the battery now and after every change, until the returned function is called.
 * A browser without the API, or one that refuses it, never calls back.
 */
export function watchBattery(
	source: BatterySource,
	onState: (state: BatteryState | null) => void,
): () => void {
	let battery: Battery | undefined;
	let stopped = false;
	const read = () => {
		if (battery) onState(batteryState(battery));
	};
	// `then` turns a synchronous throw into a rejection too.
	void Promise.resolve()
		.then(() => source.getBattery?.())
		.then((found) => {
			if (!found || stopped) return;
			battery = found;
			for (const name of EVENTS) found.addEventListener(name, read);
			read();
		})
		.catch(() => {});
	return () => {
		stopped = true;
		for (const name of EVENTS) battery?.removeEventListener(name, read);
	};
}
