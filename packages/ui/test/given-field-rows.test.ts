import { describe, expect, it } from 'vitest';
import { givenFieldRows } from '../src/slots.ts';

const fields = [
	{ path: 'name', label: 'Name' },
	{ path: 'chipNumber', label: 'Microchip number' },
	{ path: 'year', label: 'Year' },
];

describe('givenFieldRows', () => {
	it('shows only the fields a change sends, in the order given', () => {
		const rows = givenFieldRows({ id: 'pet_1', year: 2021, chipNumber: '528140000123456' }, fields);
		expect(rows.map((r) => [r.label, r.value, r.path])).toEqual([
			['Microchip number', '528140000123456', 'chipNumber'],
			['Year', '2021', 'year'],
		]);
	});

	it('reads "old → new" when the value now is known, and keeps the new value alone in `to`', () => {
		const [row] = givenFieldRows({ chipNumber: '999' }, fields, { chipNumber: '123' });
		expect(row).toMatchObject({ value: '123 \u2192 999', to: '999' });
	});

	it('shows a cleared value as a dash, and a first value alone', () => {
		const [cleared, added] = givenFieldRows(
			{ name: 'Pixel', chipNumber: null },
			[
				{ path: 'chipNumber', label: 'Microchip number' },
				{ path: 'name', label: 'Name' },
			],
			{
				chipNumber: '123',
				name: null,
			},
		);
		expect(cleared?.value).toBe('123 \u2192 \u2014');
		expect(added?.value).toBe('Pixel');
	});
});
