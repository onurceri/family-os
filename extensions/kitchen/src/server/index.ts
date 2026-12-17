import { defineExtension } from '@famos/sdk';
import pkg from '../../package.json' with { type: 'json' };
import de from '../messages/de.json' with { type: 'json' };
import en from '../messages/en.json' with { type: 'json' };
import es from '../messages/es.json' with { type: 'json' };
import nl from '../messages/nl.json' with { type: 'json' };
import tr from '../messages/tr.json' with { type: 'json' };
import { kitchenChanged, kitchenEdit, kitchenView } from './capabilities.ts';
import {
	addToMealPlan,
	aiMealPlan,
	getMealPlan,
	mealsDigest,
	removeMealPlanEntry,
	updateMealPlanEntry,
} from './meal-plan.ts';
import {
	aiListRecipes,
	archiveRecipe,
	createRecipe,
	getRecipe,
	getRecipePhoto,
	searchRecipesRoute,
	setRecipePhoto,
	updateRecipe,
	uploadRecipePhoto,
} from './recipes.ts';
import { searchIndex } from './search.ts';
import { addIngredientsToShopping } from './shopping.ts';
import { migrations } from './store.ts';
import { mealKind, mealOffKind, recipeKind } from './understand.ts';

/**
 * Kitchen: recipes (typed in, or proposed by the AI from the Inbox), a weekly meal plan and
 * "ingredients to the shopping list". Ingredients are free text lines; on the way to the shopping
 * list the amount is read off as the quantity, nothing is converted. It reaches the shopping list only through the `lists` action, never its tables.
 */
export default defineExtension({
	manifest: pkg.famos,
	messages: { en, tr, de, es, nl },
	migrations,
	ai: {
		index: searchIndex,
		kinds: [recipeKind, mealKind, mealOffKind],
		grants: [
			{
				id: 'kitchen.recipes',
				label: 'kitchen:agent_thing_recipes',
				what: 'kitchen:agent_thing_recipes_what',
			},
			{
				id: 'kitchen.mealPlan',
				label: 'kitchen:agent_thing_mealPlan',
				what: 'kitchen:agent_thing_mealPlan_what',
			},
			{
				id: 'kitchen.remove',
				label: 'kitchen:agent_thing_remove',
				what: 'kitchen:agent_thing_remove_what',
				risk: 'high',
				removes: true,
			},
		],
	},
	actions: [
		createRecipe,
		updateRecipe,
		archiveRecipe,
		setRecipePhoto,
		addToMealPlan,
		updateMealPlanEntry,
		removeMealPlanEntry,
		addIngredientsToShopping,
		aiListRecipes,
		aiMealPlan,
		mealsDigest,
	],
	routes: [searchRecipesRoute, getRecipe, getRecipePhoto, uploadRecipePhoto, getMealPlan],
	events: [kitchenChanged],
	capabilities: [kitchenView, kitchenEdit],
});
