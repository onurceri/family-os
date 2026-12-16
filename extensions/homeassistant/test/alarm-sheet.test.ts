import { describe, expect, it } from 'vitest';
import type { Value } from '../src/contract/index.ts';
import {
	alarmSheetOf,
	firstMode,
	MAX_KEYPAD,
	needsCode,
	operationOf,
	typeKey,
} from '../src/web/alarm-sheet.ts';

const alarm = (state: string, alarm?: Extract<Value, { kind: 'state' }>['alarm']): Value => ({
	kind: 'state',
	domain: 'alarm_control_panel',
	state,
	temperature: null,
	...(alarm ? { alarm } : {}),
});

describe('an alarm sheet', () => {
	it('disarms anything but a disarmed alarm, and arms that in a mode it offers', () => {
		const details = {
			codeFormat: 'number' as const,
			codeToArm: true,
			modes: ['home' as const, 'away' as const],
		};
		for (const state of ['armed_away', 'arming', 'pending', 'triggered']) {
			const sheet = alarmSheetOf(alarm(state, details));
			expect(sheet && operationOf(sheet, null), state).toBe('alarm_disarm');
		}
		const off = alarmSheetOf(alarm('disarmed', details));
		if (!off) throw new Error('expected a sheet');
		expect(operationOf(off, null)).toBeNull();
		expect(operationOf(off, 'away')).toBe('alarm_arm_away');
		expect(firstMode(off)).toBeNull();
		expect(firstMode({ ...off, modes: ['night'] })).toBe('night');
	});

	it('is urgent while it sounds or is about to', () => {
		expect(alarmSheetOf(alarm('triggered'))?.urgent).toBe(true);
		expect(alarmSheetOf(alarm('pending'))?.urgent).toBe(true);
		expect(alarmSheetOf(alarm('armed_home'))?.urgent).toBe(false);
	});

	it('asks for the code to disarm when the alarm has one, and to arm when it says so', () => {
		const sheet = alarmSheetOf(
			alarm('disarmed', { codeFormat: 'text', codeToArm: false, modes: ['away'] }),
		);
		if (!sheet) throw new Error('expected a sheet');
		expect(needsCode(sheet, 'alarm_disarm')).toBe(true);
		expect(needsCode(sheet, 'alarm_arm_away')).toBe(false);
		expect(needsCode({ ...sheet, codeToArm: true }, 'alarm_arm_away')).toBe(true);
		expect(needsCode({ ...sheet, codeFormat: null }, 'alarm_disarm')).toBe(false);
	});

	it('reads an alarm that does not say what it asks for as one with no code and no modes', () => {
		expect(alarmSheetOf(alarm('disarmed'))).toMatchObject({ codeFormat: null, modes: [] });
		expect(alarmSheetOf({ kind: 'text', text: 'x' })).toBeNull();
	});
});

describe('the keypad', () => {
	it('takes digits, takes the last one back, and nothing else', () => {
		expect(typeKey('', '4')).toBe('4');
		expect(typeKey('47', 'Backspace')).toBe('4');
		expect(typeKey('', 'Backspace')).toBe('');
		for (const key of ['a', 'Enter', ' ', '11', '-']) expect(typeKey('4', key)).toBe('4');
		expect(typeKey('1'.repeat(MAX_KEYPAD), '2')).toBe('1'.repeat(MAX_KEYPAD));
	});
});
