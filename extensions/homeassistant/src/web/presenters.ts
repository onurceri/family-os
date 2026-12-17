import { changePresenter } from '@famos/ui/slots';
import { House } from '@lucide/svelte';

const NAMED = new Set([
	'turn_on',
	'turn_off',
	'start',
	'pause',
	'return_to_base',
	'media_play',
	'media_pause',
	'press',
]);

/** Switching something in the home, as an agent suggests it: the thing, and what is done to it. */
export const switchPresenter = changePresenter<{ operation?: string }>({
	actionId: 'homeassistant.switch',
	kindKey: 'homeassistant:kind_home_thing',
	titleKey: 'homeassistant:draft_title_switch',
	icon: House,
	fields: (input, c) =>
		input.operation
			? [
					{
						label: c.t('homeassistant:draft_operation'),
						value: NAMED.has(input.operation)
							? c.t(`homeassistant:op_${input.operation}`)
							: input.operation,
						path: 'operation',
					},
				]
			: [],
});

/** A thermostat's new mode, target or preset. */
export const setClimatePresenter = changePresenter<{ value?: number | string }>({
	actionId: 'homeassistant.setClimate',
	kindKey: 'homeassistant:kind_home_thing',
	titleKey: 'homeassistant:draft_title_set_climate',
	icon: House,
	fields: (input, c) =>
		input.value !== undefined
			? [{ label: c.t('homeassistant:draft_value'), value: String(input.value), path: 'value' }]
			: [],
});

/** Arming the alarm, never disarming it. */
export const armAlarmPresenter = changePresenter<{ mode?: string }>({
	actionId: 'homeassistant.armAlarm',
	kindKey: 'homeassistant:kind_home_thing',
	titleKey: 'homeassistant:draft_title_arm_alarm',
	icon: House,
	fields: (input, c) =>
		input.mode
			? [
					{
						label: c.t('homeassistant:draft_value'),
						value: c.t(`homeassistant:alarm_mode_${input.mode}`),
						path: 'mode',
					},
				]
			: [],
});
