import { describe, expect, it, vi } from 'vitest';

vi.mock('#lib/extensions.js', () => ({
	contributions: { extension: (id: string) => ({ labelKey: `${id}:feature_name` }) },
}));
vi.mock('#lib/i18n.svelte.js', () => ({
	t: (key: string) => key,
	tDynamic: (key: string) =>
		({ 'vehicles:feature_name': 'Vehicles', 'vehicles:thing': 'Vehicles', 'x:trip': 'Trips' })[
			key
		] ?? key,
}));

const { grantName } = await import('./names.js');
const areas = [
	{
		id: 'vehicles',
		group: null,
		things: [
			{ id: 'vehicles.cars', label: 'vehicles:thing' },
			{ id: 'vehicles.trips', label: 'x:trip' },
		],
	},
] as unknown as Parameters<typeof grantName>[1];

describe('grantName', () => {
	it('says a name once when the thing is called like its area', () => {
		expect(grantName('vehicles.cars', areas)).toBe('Vehicles');
		expect(grantName('vehicles.trips', areas)).toBe('Vehicles: Trips');
	});
});
