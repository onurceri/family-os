import type { Values } from '../contract/index.js';

/**
 * What the values card reports to Today: how many rows it shows, and the quiet line only where
 * Home Assistant is connected (an empty key says nothing). A family that never connected it is
 * not told about it.
 */
export const valuesReport = (values: Pick<Values, 'status'> | null, count: number) => ({
	count,
	quietKey: values && values.status !== 'not_connected' ? 'homeassistant:quiet_values' : '',
});
