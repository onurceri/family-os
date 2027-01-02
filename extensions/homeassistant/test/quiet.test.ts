import { describe, expect, it } from 'vitest';
import { valuesReport } from '../src/web/quiet.js';

describe("the values card's report to Today", () => {
	it('says nothing about Home Assistant while it is not connected', () => {
		expect(valuesReport({ status: 'not_connected' }, 0)).toEqual({ count: 0, quietKey: '' });
		expect(valuesReport(null, 0)).toEqual({ count: 0, quietKey: '' });
	});

	it('may say there is nothing to show once it is connected', () => {
		expect(valuesReport({ status: 'ok' }, 0).quietKey).toBe('homeassistant:quiet_values');
		expect(valuesReport({ status: 'unavailable' }, 0).quietKey).toBe('homeassistant:quiet_values');
	});
});
