import type { AppContext } from '@famos/ui/app';
import { isAlarm, isClimate, type Values } from '../contract/index.js';
import { POLL_MS, SETTLE_MS, type SwitchRequest, valueKey } from './controls.js';
import { setClimate, switchItem } from './data.js';
import type { HomeAssistantT } from './i18n.js';

type Shown = Values['items'][number];

const CLIMATE = new Set(['set_hvac_mode', 'set_temperature', 'set_preset_mode']);
/** A request a thermostat takes: one of its three operations, with what it sets. */
const isClimateRequest = (
	request: SwitchRequest,
): request is {
	operation: 'set_hvac_mode' | 'set_temperature' | 'set_preset_mode';
	value: number | string;
} => CLIMATE.has(request.operation) && request.value !== undefined;

/**
 * Switching from a list of rows: asks for the switch, says "Switching…" on that row until the
 * value changes (reading every two seconds, for ten at most), and says what could not be switched.
 * Home Assistant is called by a job after the request, so the row learns the result from the next
 * read, or from the failure the server sends only to the person who switched.
 */
export function createSwitcher(options: {
	app: AppContext;
	t: HomeAssistantT;
	/** Reads the values again and returns them (null when they could not be read). */
	reload: () => Promise<Values | null>;
	/** The rows shown now, to name the one that failed. */
	shown: () => readonly Shown[];
	/** A row whose open sheet says itself what came of it (an alarm's). */
	quiet?: (id: string) => boolean;
}) {
	const { app, t } = options;
	const pending = $state<Record<string, true>>({});
	const timers = new Map<string, ReturnType<typeof setInterval>>();

	function settle(id: string) {
		clearInterval(timers.get(id));
		timers.delete(id);
		delete pending[id];
	}

	function fail(id: string) {
		const item = options.shown().find((shown) => shown.id === id);
		settle(id);
		if (!item || options.quiet?.(id)) return;
		const key = isClimate(item.entityId)
			? 'set_failed'
			: isAlarm(item.entityId)
				? 'alarm_set_failed'
				: 'switch_failed';
		app.toast(t(key, { name: item.label }));
	}

	/** Asks for one switch, or for several in turn (a sheet that asked first can change more than one thing). */
	async function run(item: Shown, request: SwitchRequest | readonly SwitchRequest[]) {
		if (pending[item.id]) return;
		pending[item.id] = true;
		const before = valueKey(item.value);
		try {
			for (const one of Array.isArray(request) ? request : [request]) {
				if (!isClimate(item.entityId)) await switchItem(item.id, one);
				else if (isClimateRequest(one)) await setClimate(item.id, one);
			}
		} catch {
			fail(item.id);
			return;
		}
		const started = Date.now();
		clearInterval(timers.get(item.id));
		timers.set(
			item.id,
			setInterval(async () => {
				const values = await options.reload();
				const now = values?.items.find((v) => v.id === item.id);
				if ((now && valueKey(now.value) !== before) || Date.now() - started >= SETTLE_MS)
					settle(item.id);
			}, POLL_MS),
		);
	}

	const off = app.onEvent('homeassistant.switch.failed', (_name, payload) => {
		const id = (payload as { id?: unknown } | null)?.id;
		if (typeof id === 'string') fail(id);
	});

	return {
		/** Whether the row is waiting for its switch. */
		busy: (id: string) => pending[id] === true,
		run,
		stop() {
			off();
			for (const timer of timers.values()) clearInterval(timer);
			timers.clear();
		},
	};
}
