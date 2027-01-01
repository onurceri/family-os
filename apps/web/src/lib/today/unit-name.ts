import { t } from '../i18n.svelte.js';
import type { Place } from './layout.js';
import type { TodayData } from './today-data.svelte.js';
import type { BroadsheetUnit } from './units.js';

/** What a unit is called where it is arranged. */
export function unitName(data: TodayData, unit: BroadsheetUnit): string {
	if (unit.id === 'ahead') return t('home_ahead_title');
	const blocks = unit.id === 'foot' ? unit.blocks : [unit.id];
	return [...new Set(blocks.map((b) => data.blockName(b)))].join(', ');
}

/** What the live region says while a unit is moved (`columns`: how many there are). */
export function sayMove(
	name: string,
	what: 'picked' | 'at' | 'dropped' | 'cancelled',
	place: Place | null,
	columns: number,
): string {
	if (what === 'picked') return t('edit_picked', { name });
	if (what === 'dropped') return t('edit_dropped', { name });
	if (what === 'cancelled' || !place) return t('edit_cancelled', { name });
	const position = place.index + 1;
	return columns > 1
		? t('edit_at', { name, column: place.column + 1, position })
		: t('edit_at_list', { name, position });
}
