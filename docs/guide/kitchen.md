# Kitchen

**Household → Kitchen**: recipes and a simple meal plan, with a **Recipes** / **Meal plan** switch between them. No units or conversions; ingredients are lines of text. This is an extension an admin installs ([Extensions](extensions.md)).

## Recipes

1. **Add recipe.**
2. Fill in **Name** (only required), **Servings** (as written, 4 or 4–6), **Total time in minutes**, **Ingredients** and **Steps** (one per line), **Notes**, **Source (web address)** (kept as a link only; nothing is fetched), **Labels** (comma-separated).

**Good to know**
- On a recipe: **Edit**, **Add photo** (JPEG, PNG or WebP under 8 MB; its location data is removed), **Archive recipe** (tap again).
- **Search recipes** and the label filter find recipes.

### Ingredients to the shopping list

1. Tick ingredients on a recipe (**Select all** ticks all).
2. **Add selected to shopping list** (choose the list if you have several; needs Lists on).

**Good to know**
- Product becomes the name, amount the quantity; a preparation note after a comma ("Lemon, zest and juice") is dropped from the name.
- Items already on the list are left alone, not added twice.
- A message and list say what was added, what was there ("Chicken breast is already on the list (500 g; the recipe needs 600 g)") and what was not.

## Meal plan

One week at a time; each day has **Breakfast**, **Lunch**, **Dinner**.

1. Tap an empty slot, or **+** on a day (any slot, **Other** included).
2. Pick a recipe, or **Something else (write it)** and type the meal.

**Good to know**
- Slots can hold several meals; **×** removes one.
- Arrows change week; **This week** returns.
- Today's meals show on Today.

### A recipe onto the plan

1. Recipe page: **Put it on the meal plan** (or the calendar button on its card in **Recipes**).
2. Choose **Day** and **Meal**, **Add**; the message **Added to the meal plan** has **See the plan**.

The same dish already planned for that meal and day asks you to tick **Add it anyway**.

## What the AI does here

A recipe shared to Quick add (photo, text, message) becomes a suggested recipe with one ingredient per line, in the original language; it can also suggest a meal ("pasta on Friday"). The assistant answers "what is for dinner" and "what recipes do we have". You approve every change.

To exclude the kitchen, set **Kitchen** to **Off** in **Settings → AI → What the AI may read**.

## Who can do what

- Members who may edit the kitchen change things directly.
- Supervised members can look; their recipe and meal plan changes wait for approval ([Quick add](quick-add.md#when-you-may-not-approve)). Only editors add photos.
- Archiving a recipe hides it; planned meals using it stay.
