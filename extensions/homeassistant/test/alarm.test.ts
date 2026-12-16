import { describe, expect, it } from 'vitest';
import type { Value } from '../src/contract/index.ts';
import { alarmOf, isUrgentAlarm, urgentFirst, withoutAlarms } from '../src/web/alarm.ts';

const alarm = (state: string): Value => ({
	kind: 'state',
	domain: 'alarm_control_panel',
	state,
	temperature: null,
});
const door: Value = { kind: 'binary', on: false, deviceClass: 'door' };
const row = (entityId: string, value: Value) => ({ entityId, value });

describe('alarm rows', () => {
	it('knows an alarm that sounds or is about to', () => {
		expect(isUrgentAlarm(alarm('triggered'))).toBe(true);
		expect(isUrgentAlarm(alarm('pending'))).toBe(true);
		expect(isUrgentAlarm(alarm('armed_away'))).toBe(false);
		expect(isUrgentAlarm(alarm('disarmed'))).toBe(false);
		expect(isUrgentAlarm(door)).toBe(false);
	});

	it('puts a sounding alarm first and keeps the family order otherwise', () => {
		const doorRow = row('binary_sensor.door', door);
		const rows = [doorRow, row('alarm_control_panel.home', alarm('armed_away'))];
		expect(urgentFirst(rows)).toEqual(rows);
		const sounding = [doorRow, row('alarm_control_panel.home', alarm('triggered'))];
		expect(urgentFirst(sounding).map((r) => r.entityId)).toEqual([
			'alarm_control_panel.home',
			'binary_sensor.door',
		]);
	});

	it('leaves alarms out of a display list and finds the one for its pill', () => {
		const doorRow = row('binary_sensor.door', door);
		const rows = [doorRow, row('alarm_control_panel.home', alarm('disarmed'))];
		expect(withoutAlarms(rows).map((r) => r.entityId)).toEqual(['binary_sensor.door']);
		expect(alarmOf(rows)?.entityId).toBe('alarm_control_panel.home');
		expect(alarmOf([doorRow])).toBeNull();
		expect(alarmOf([row('alarm_control_panel.home', { kind: 'unavailable' })])).toBeNull();
	});
});
