import {
	type AddShoppingItemsInput,
	SHOPPING_QUANTITY_MAX,
	titleKey,
} from '@famos/ext-lists/contract';
import { defineAction, isFamosError, type UnitOfWork } from '@famos/sdk';
import { z } from 'zod';
import { AddToShoppingSchema } from '../contract/index.ts';
import { kitchenView } from './capabilities.ts';
import { ingredientToItem } from './ingredient.ts';
import { loadRecipe } from './recipes.ts';

/** A recipe line compared loosely: case, spacing and trailing punctuation do not count. */
const lineKey = (line: string, locale: string) =>
	line
		.trim()
		.replace(/\s+/g, ' ')
		.replace(/[\s.,;:!]+$/u, '')
		.toLocaleLowerCase(locale);

/**
 * The amounts of two lines of one product, side by side ("200 g + 2 tbsp"): nothing is added up.
 * Amounts that do not fit the field end in "…" so none goes missing unseen.
 */
function bothAmounts(first: string | null | undefined, next: string): string {
	const both = first ? `${first} + ${next}` : next;
	if (both.length <= SHOPPING_QUANTITY_MAX) return both;
	return `${both.slice(0, SHOPPING_QUANTITY_MAX - 1).replace(/[\s+]+$/u, '')}…`;
}

/**
 * What is still to buy on the list (the default list when none is named), as the person sees it.
 * Empty when they cannot see lists: the add itself then answers with the right error.
 */
async function openItems(
	uow: UnitOfWork,
	listId: string | undefined,
): Promise<{ listId: string | null; items: { title: string; quantity: string | null }[] }> {
	try {
		const { lists } = await uow.run<
			Record<string, never>,
			{
				lists: {
					id: string;
					items: { title: string; quantity: string | null; bought: boolean }[];
				}[];
			}
		>('lists.shoppingList', {});
		const list = listId ? lists.find((l) => l.id === listId) : lists[0];
		return {
			listId: list?.id ?? null,
			items: list?.items.filter((i) => !i.bought) ?? [],
		};
	} catch (error) {
		if (isFamosError(error)) return { listId: null, items: [] };
		throw error;
	}
}

/**
 * "Put the ingredients on the shopping list": the chosen lines of a recipe become shopping items,
 * the product as the title and the amount as the quantity ("2 tbsp olive oil" is "Olive oil",
 * "2 tbsp"). Units and preparation words come from the language packs; nothing is converted.
 * A line is matched to the recipe's text ignoring case, spacing and trailing punctuation; lines
 * that match nothing are handed back in `unknownLines`. An item already on the list is matched by
 * its title and left as it is. The lists action runs as
 * the person, so its own permission and approval rules apply; when Lists is turned off it
 * answers `feature_off`.
 */
export const addIngredientsToShopping = defineAction({
	id: 'kitchen.addIngredientsToShopping',
	draftTitle: 'kitchen:draft_title_add_ingredients_to_shopping',
	ai: {
		agentsOnly: true,
		thing: 'kitchen.mealPlan',
		description: 'Put ingredients on the shopping list',
	},
	title: 'Put ingredients on the shopping list',
	input: AddToShoppingSchema,
	output: z.object({
		listId: z.string(),
		/** Items put on the list, including bought ones that came back to buy. */
		added: z.number().int(),
		alreadyThere: z.number().int(),
		/** The items already on the list, with its quantity and the recipe's, to tell them apart. */
		existing: z.array(
			z.object({
				title: z.string(),
				listQuantity: z.string().nullable(),
				recipeQuantity: z.string().nullable(),
			}),
		),
		/** Lines that are not ingredients of this recipe, so nothing was added for them. */
		unknownLines: z.array(z.string()),
	}),
	// The lists action decides who may add and whether a draft is needed; here the person only
	// has to see the recipe.
	requires: kitchenView.id,
	approval: 'ai',
	async run(uow, { recipeId, lines, listId }) {
		const recipe = await loadRecipe(uow.db, recipeId);
		const { locale } = await uow.family.settings();
		// Each recipe line by its loose key, so the item is read from the recipe's own text.
		const known = new Map(
			(JSON.parse(recipe.ingredients) as string[]).map((line) => [lineKey(line, locale), line]),
		);
		const words = {
			units: [...uow.vocabulary('lists:quantity_units'), ...uow.vocabulary('kitchen:words_units')],
			links: uow.vocabulary('kitchen:words_amount_link'),
			preparation: uow.vocabulary('kitchen:words_preparation'),
		};
		const items = new Map<string, NonNullable<ReturnType<typeof ingredientToItem>>>();
		// A line asked for is read as often as the recipe has it (dough and filling), no more.
		const left = new Map<string, number>();
		for (const line of JSON.parse(recipe.ingredients) as string[]) {
			const key = lineKey(line, locale);
			left.set(key, (left.get(key) ?? 0) + 1);
		}
		const unknownLines: string[] = [];
		for (const line of lines) {
			const recipeLine = known.get(lineKey(line, locale));
			if (recipeLine === undefined) {
				unknownLines.push(line);
				continue;
			}
			const times = left.get(lineKey(line, locale)) as number;
			if (times === 0) continue;
			left.set(lineKey(line, locale), times - 1);
			const item = ingredientToItem(recipeLine, words, locale);
			if (!item) continue;
			const key = titleKey(item.title, locale);
			const first = items.get(key);
			if (!first) items.set(key, item);
			else if (item.quantity)
				items.set(key, { ...first, quantity: bothAmounts(first.quantity, item.quantity) });
		}
		if (items.size === 0)
			return { listId: listId ?? '', added: 0, alreadyThere: 0, existing: [], unknownLines };
		// An old entry written like a recipe line ("Lemon, zest and juice") is the same product as
		// the cleaned item ("Lemon"): compare on the cleaned titles, so it is not added next to it.
		const onList = await openItems(uow, listId);
		const sameProduct = new Map<string, { title: string; quantity: string | null }>();
		for (const row of onList.items) {
			const cleaned = ingredientToItem(row.title, words, locale)?.title ?? row.title;
			const key = titleKey(cleaned, locale);
			if (!sameProduct.has(key)) sameProduct.set(key, row);
		}
		const wanted = [...items.values()];
		const matched = wanted.map((item) => sameProduct.get(titleKey(item.title, locale)));
		const toAdd = wanted.filter((_, index) => !matched[index]);
		let result: {
			listId: string;
			addedIds: string[];
			merged: { id: string }[];
			items: { id: string; title: string; quantity: string | null }[];
		} = {
			listId: onList.listId ?? listId ?? '',
			addedIds: [],
			merged: [],
			items: [],
		};
		if (toAdd.length > 0) {
			// A recipe never lowers or replaces what someone already put on the list.
			const input: AddShoppingItemsInput = {
				...(listId && { listId }),
				items: toAdd,
				whenOnList: 'keep',
			};
			result = await uow.run<AddShoppingItemsInput, typeof result>('lists.addShoppingItems', input);
		}
		// The result lists one item per input item, in order. A bought item comes back to buy
		// even when asked to keep what is there, so it counts as added.
		const fresh = new Set([...result.addedIds, ...result.merged.map((m) => m.id)]);
		let next = 0;
		const existing = wanted.flatMap((item, index) => {
			const found = matched[index];
			if (found)
				return [
					{
						title: found.title,
						listQuantity: found.quantity,
						recipeQuantity: item.quantity ?? null,
					},
				];
			const row = result.items[next++];
			return row && !fresh.has(row.id)
				? [{ title: row.title, listQuantity: row.quantity, recipeQuantity: item.quantity ?? null }]
				: [];
		});
		return {
			listId: result.listId,
			added: fresh.size,
			alreadyThere: existing.length,
			existing,
			unknownLines,
		};
	},
});
