import { describe, expect, it, vi } from 'vitest';
import { type Battery, batteryState, needsCharger, watchBattery } from '../src/web/battery.ts';

const fake = (level: number, charging = false) =>
	Object.assign(new EventTarget(), { level, charging }) as Battery;
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('battery state', () => {
	it('rounds the level to whole percent within 0 and 100', () => {
		expect(batteryState({ level: 0.456, charging: false })).toEqual({
			percent: 46,
			charging: false,
		});
		expect(batteryState({ level: 1, charging: true })).toEqual({ percent: 100, charging: true });
		expect(batteryState({ level: -0.1, charging: false })?.percent).toBe(0);
		expect(batteryState({ level: 1.2, charging: false })?.percent).toBe(100);
		expect(batteryState({ level: Number.NaN, charging: false })).toBeNull();
	});

	it('needs its charger when low and not charging', () => {
		expect(needsCharger({ percent: 20, charging: false })).toBe(true);
		expect(needsCharger({ percent: 21, charging: false })).toBe(false);
		expect(needsCharger({ percent: 5, charging: true })).toBe(false);
	});

	it('follows level and charging changes until stopped', async () => {
		const battery = fake(0.8);
		const seen = vi.fn();
		const stop = watchBattery({ getBattery: async () => battery }, seen);
		await settle();
		expect(seen).toHaveBeenLastCalledWith({ percent: 80, charging: false });

		battery.level = 0.79;
		battery.dispatchEvent(new Event('levelchange'));
		expect(seen).toHaveBeenLastCalledWith({ percent: 79, charging: false });
		(battery as { charging: boolean }).charging = true;
		battery.dispatchEvent(new Event('chargingchange'));
		expect(seen).toHaveBeenLastCalledWith({ percent: 79, charging: true });

		stop();
		seen.mockClear();
		battery.dispatchEvent(new Event('levelchange'));
		battery.dispatchEvent(new Event('chargingchange'));
		expect(seen).not.toHaveBeenCalled();
	});

	it('says nothing when stopped before the battery arrived', async () => {
		const battery = fake(0.5);
		const add = vi.spyOn(battery, 'addEventListener');
		const seen = vi.fn();
		watchBattery({ getBattery: async () => battery }, seen)();
		await settle();
		expect(seen).not.toHaveBeenCalled();
		expect(add).not.toHaveBeenCalled();
	});

	it('stays silent where the API is missing, rejects or throws', async () => {
		const seen = vi.fn();
		watchBattery({}, seen)();
		watchBattery({ getBattery: () => Promise.reject(new Error('no')) }, seen);
		watchBattery(
			{
				getBattery: () => {
					throw new Error('no');
				},
			},
			seen,
		);
		await settle();
		expect(seen).not.toHaveBeenCalled();
	});
});
