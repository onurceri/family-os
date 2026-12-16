import {
	ALARM_URGENT_STATES,
	type Alarm,
	type AlarmMode,
	type AlarmOperation,
	type Value,
} from '../contract/index.js';

/**
 * What an alarm's sheet offers, from its reading: disarming when it is armed, arming or about to
 * sound (or sounds), and the modes to arm in when it is disarmed; and whether that needs the code.
 */
export interface AlarmSheet {
	state: string;
	/** Sounding, or about to: shown in the attention colour. */
	urgent: boolean;
	/** Disarmed: it offers its modes; anything else is disarmed. */
	disarmed: boolean;
	modes: readonly AlarmMode[];
	codeFormat: Alarm['codeFormat'];
	codeToArm: boolean;
}

export function alarmSheetOf(value: Value): AlarmSheet | null {
	if (value.kind !== 'state' || value.domain !== 'alarm_control_panel') return null;
	const alarm = value.alarm ?? { codeFormat: null, codeToArm: true, modes: [] };
	return {
		state: value.state,
		urgent: ALARM_URGENT_STATES.includes(value.state),
		disarmed: value.state === 'disarmed',
		modes: alarm.modes,
		codeFormat: alarm.codeFormat,
		codeToArm: alarm.codeToArm,
	};
}

/** The operation the sheet sends: disarming, or arming in the chosen mode (null before one is). */
export function operationOf(sheet: AlarmSheet, mode: AlarmMode | null): AlarmOperation | null {
	if (!sheet.disarmed) return 'alarm_disarm';
	return mode ? `alarm_arm_${mode}` : null;
}

/** Whether that operation needs the code: disarming when the alarm has one, arming when it says so. */
export const needsCode = (sheet: AlarmSheet, operation: AlarmOperation): boolean =>
	sheet.codeFormat !== null && (operation === 'alarm_disarm' || sheet.codeToArm);

/** The mode chosen at first: the only one, or none until a tap. */
export const firstMode = (sheet: AlarmSheet): AlarmMode | null =>
	sheet.modes.length === 1 ? (sheet.modes[0] ?? null) : null;

/** The longest code typed on the keypad. */
export const MAX_KEYPAD = 12;

/** A digit typed on the keypad (or the keyboard), or the last one taken back. */
export function typeKey(code: string, key: string): string {
	if (key === 'Backspace') return code.slice(0, -1);
	if (/^[0-9]$/.test(key) && code.length < MAX_KEYPAD) return code + key;
	return code;
}
