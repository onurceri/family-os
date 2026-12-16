import { ALARM_URGENT_STATES, isAlarm, type Value } from '../contract/index.js';

type Shown = { entityId: string; value: Value };

/** Whether a value is an alarm that sounds, or is about to. */
export const isUrgentAlarm = (value: Value): boolean =>
	value.kind === 'state' &&
	value.domain === 'alarm_control_panel' &&
	ALARM_URGENT_STATES.includes(value.state);

/** The rows in the family's order, but an alarm that sounds, or is about to, first. */
export function urgentFirst<T extends Shown>(items: readonly T[]): T[] {
	const urgent = items.filter((item) => isUrgentAlarm(item.value));
	return urgent.length === 0
		? [...items]
		: [...urgent, ...items.filter((item) => !isUrgentAlarm(item.value))];
}

/** The rows a display lists: an alarm is shown there only as its own pill. */
export const withoutAlarms = <T extends Shown>(items: readonly T[]): T[] =>
	items.filter((item) => !isAlarm(item.entityId));

/** The alarm a display's pill shows: the first one the family picked that reads a state. */
export const alarmOf = <T extends Shown>(items: readonly T[]): T | null =>
	items.find((item) => isAlarm(item.entityId) && item.value.kind === 'state') ?? null;
