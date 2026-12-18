import { controlDomain, type Operation, operationsOf } from '../contract/index.ts';

/** The part of the home a key grants for each kind of thing an agent may switch. */
export const AGENT_PARTS: Partial<Record<string, string>> = {
	light: 'homeassistant.light',
	switch: 'homeassistant.switch',
	input_boolean: 'homeassistant.switch',
	button: 'homeassistant.switch',
	input_button: 'homeassistant.switch',
	fan: 'homeassistant.fan',
	humidifier: 'homeassistant.fan',
	media_player: 'homeassistant.media',
	scene: 'homeassistant.scene',
	script: 'homeassistant.scene',
	vacuum: 'homeassistant.vacuum',
	climate: 'homeassistant.climate',
	alarm_control_panel: 'homeassistant.alarmArm',
};

/**
 * What an agent may do to an entity: nothing to a kind no key may switch (locks, covers, valves),
 * and only arming an alarm, never disarming it.
 */
export function agentOperations(entityId: string): Operation[] {
	const domain = controlDomain(entityId);
	if (!domain || !AGENT_PARTS[domain]) return [];
	const ops = operationsOf(entityId);
	return domain === 'alarm_control_panel'
		? ops.filter((op) => op.startsWith('alarm_arm_'))
		: [...ops];
}
