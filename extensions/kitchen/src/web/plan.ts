import { compareDates, isValidDate, Temporal, weekOf } from '@famos/time';
import {
	type AddToMealPlanInput,
	MEAL_SLOTS,
	type MealEntry,
	type MealSlot,
} from '../contract/index.js';

/** The meals every day offers as a place to fill; `other` shows only when something is in it. */
export const DAILY_SLOTS: readonly MealSlot[] = ['breakfast', 'lunch', 'dinner'];

/** One meal place on a day: what is planned there, and whether it is an empty place to fill. */
export interface SlotLine {
	slot: MealSlot;
	meals: MealEntry[];
}

/** A day's meal places in order: breakfast, lunch and dinner always, `other` when it has a meal. */
export function slotLines(
	date: string,
	meals: MealEntry[],
	also: readonly MealSlot[] = [],
): SlotLine[] {
	return MEAL_SLOTS.map((slot) => ({
		slot,
		meals: meals.filter((m) => m.date === date && m.slot === slot),
	})).filter(
		(line) => line.meals.length > 0 || DAILY_SLOTS.includes(line.slot) || also.includes(line.slot),
	);
}

/** The meal plan's address, opened at the week of `date`. */
export const planPath = (date: string): string => `/kitchen/plan?date=${date}`;

/** How many weeks the week of `date` lies after (or, negative, before) the week of `today`. */
export function weekOffset(today: string, date: string, weekStart: number): number {
	if (!isValidDate(date)) return 0;
	const [from] = weekOf(today, weekStart);
	const [to] = weekOf(date, weekStart);
	if (!from || !to || compareDates(from, to) === 0) return 0;
	const days = Temporal.PlainDate.from(from).until(Temporal.PlainDate.from(to), {
		largestUnit: 'days',
	}).days;
	return Math.round(days / 7);
}

/** The meal to plan again to take a removal back (what `removeMealPlanEntry` said it took off). */
export function restoreMeal(removed: {
	date: string;
	slot: MealSlot;
	recipeId: string | null;
	title: string;
	note: string | null;
}): AddToMealPlanInput {
	const { date, slot, recipeId, title, note } = removed;
	return { date, slot, title, ...(recipeId && { recipeId }), ...(note && { note }) };
}

/**
 * The meals waiting for approval for one place on the plan, with the dish when it was written out
 * (a recipe is named by the suggestion itself). A day with nothing else in `other` has no such
 * place, so `other` is not shown until approved.
 */
export function waitingFor<C extends { input: unknown }>(
	changes: readonly C[],
	date: string,
	slot: MealSlot,
): { change: C; title: string }[] {
	return changes.flatMap((change) => {
		const input = change.input as Partial<AddToMealPlanInput>;
		return input.date === date && (input.slot ?? 'dinner') === slot
			? [{ change, title: input.title ?? '' }]
			: [];
	});
}
