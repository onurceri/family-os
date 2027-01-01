import { blockOfCard } from './blocks.js';
import { DAY_COLUMN, resolveColumns, resolveList, type TodayLayout, type Unit } from './layout.js';
import type { Card, TodayData } from './today-data.svelte.js';

/** One thing of Broadsheet's Today that stands somewhere: a block, or a group under one label. */
export interface BroadsheetUnit extends Unit {
	/** Its place in a phone's one column while no order is kept for it. */
	o: number;
	/** The blocks it shows: taking it away hides them. */
	blocks: string[];
	/** Stands where the style puts it and is not dragged. */
	fixed?: boolean;
}

const ATMOSPHERE = 0;
const FAMILY = 2;

/** What of Today's data says which units there are. */
export type UnitSource = Pick<
	TodayData,
	| 'showsDay'
	| 'countsBlock'
	| 'mealsBlock'
	| 'dayCards'
	| 'rowCards'
	| 'todoCards'
	| 'glanceCards'
	| 'aheadCards'
	| 'footCards'
> & { members: { length: number } };

/** The cards that stand by their block: those of the day, the rows and the glances. */
export const blockCards = (data: UnitSource): Card[] => [
	...data.dayCards,
	...data.rowCards,
	...data.glanceCards,
];

/**
 * The units in the style's own arrangement, column by column, top to bottom. From 1280 px
 * (`three`) everyone's status and the chores stand with the atmosphere and the tasks with what
 * needs doing; narrower, the first two join the family's column and the tasks the day.
 */
export function broadsheetUnits(data: UnitSource, three: boolean): BroadsheetUnit[] {
	const columns: BroadsheetUnit[][] = [[], [], []];
	const seen = new Set<string>();
	const add = (id: string, column: number, o: number, rest: Partial<BroadsheetUnit> = {}) => {
		if (seen.has(id)) return;
		seen.add(id);
		columns[column]?.push({ id, column, o, blocks: [id], ...rest });
	};
	const side = three ? ATMOSPHERE : FAMILY;

	add('clock', ATMOSPHERE, 1, { blocks: ['clock', 'greeting'] });
	add('weather', ATMOSPHERE, 2);
	add('photo', ATMOSPHERE, 15);
	add('steps', DAY_COLUMN, 4, { fixed: true });
	add('next', DAY_COLUMN, 5);
	if (data.showsDay) add('day', DAY_COLUMN, 7);
	add('needs', FAMILY, 3);
	if (data.members.length > 0) add('family', side, 6);
	if (data.countsBlock) add(data.countsBlock, side, 8);
	for (const c of data.dayCards) add(blockOfCard(c), DAY_COLUMN, 9);
	for (const c of data.rowCards.filter((c) => !(three && c.todo))) {
		add(blockOfCard(c), DAY_COLUMN, 10);
	}
	for (const c of data.glanceCards) add(blockOfCard(c), FAMILY, 8);
	if (three) for (const c of data.todoCards) add(blockOfCard(c), FAMILY, 10);
	add('nextDays', DAY_COLUMN, 11);
	if (data.aheadCards.length > 0) {
		add('ahead', DAY_COLUMN, 12, { blocks: data.aheadCards.map(blockOfCard) });
	}
	add('done', DAY_COLUMN, 14);
	if (data.mealsBlock) add(data.mealsBlock.id, FAMILY, 13);
	add('search', ATMOSPHERE, 16, { fixed: true });
	add('capture', FAMILY, 16, { fixed: true });
	add('quiet', FAMILY, 17, { fixed: true });
	if (data.footCards.length > 0) {
		add('foot', FAMILY, 18, { blocks: data.footCards.map(blockOfCard) });
	}
	return columns.flat();
}

/** The units a person can move now: those with something of theirs not hidden. */
export const movableUnits = (data: TodayData, units: readonly BroadsheetUnit[]) =>
	units.filter((u) => !u.fixed && u.blocks.some(data.shows));

/**
 * The order of a phone's one column when someone keeps one; undefined while it is the style's
 * own. A display has no order of its own for a narrow screen: it follows its columns.
 */
export function phoneOrder(
	units: readonly BroadsheetUnit[],
	layout: TodayLayout | null,
	familyMode: boolean,
): string[] | undefined {
	const ids = units
		.filter((u) => !u.fixed)
		.toSorted((a, b) => a.o - b.o)
		.map((u) => u.id);
	if (layout?.phone) return resolveList(layout.phone, ids);
	if (!familyMode || !layout?.columns) return undefined;
	const kept = new Set(ids);
	return resolveColumns(layout.columns, units)
		.flat()
		.filter((id) => kept.has(id));
}
