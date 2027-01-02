<script lang="ts">
	import { addDays, formatDate, todayIn, weekOf } from '@famos/time';
	import { awaitingRowText, IconButton, wide } from '@famos/ui/famos';
	import { Button } from '@famos/ui/button';
	import { latestOnly } from '@famos/ui/latest-only';
	import { ChevronDown, ChevronLeft, ChevronRight, Plus, ShoppingCart, X } from '@lucide/svelte';
	import {
		MEAL_SLOTS,
		type MealEntry,
		type MealSlot,
		type RecipeSummary,
	} from '../contract/index.js';
	import {
		addMeal,
		addToShopping,
		loadMeals,
		loadRecipe,
		loadRecipes,
		loadShoppingLists,
		type Outcome,
		removeMeal,
	} from './data.js';
	import { useKitchen } from './i18n.js';
	import KitchenFrame from './KitchenFrame.svelte';
	import { slotLines, waitingFor, weekOffset } from './plan.js';
	import PlanPanel from './PlanPanel.svelte';
	import { shoppingSummary, type ShoppingOutcome } from './shopping-summary.js';

	/**
	 * The Meal plan tab: one week at a time. Seven columns from 1280 px, a day after the other
	 * below. Each day shows breakfast, lunch and dinner; tapping an empty one opens the panel (a sheet
	 * on a phone) for that day and meal with the recipes first. `?date=` opens the week of that day.
	 */
	const { app, t } = useKitchen();

	const today = $derived(todayIn(app.timeZone(), Date.now()));
	// Opened from a toast's "See the plan": the week of the day just planned.
	let offset = $state(
		weekOffset(
			todayIn(app.timeZone(), Date.now()),
			new URLSearchParams(location.search).get('date') ?? '',
			app.weekStart(),
		),
	);
	const days = $derived(weekOf(addDays(today, offset * 7), app.weekStart()));
	let meals = $state<MealEntry[]>([]);
	let recipes = $state<RecipeSummary[]>([]);
	let loadError = $state(false);
	const mealReads = latestOnly();
	async function load() {
		const [first, last] = [days[0], days[6]];
		if (!first || !last) return;
		const current = mealReads.begin();
		try {
			const loaded = await loadMeals(first, last);
			if (!current()) return;
			meals = loaded;
			loadError = false;
		} catch {
			if (current()) loadError = true;
		}
	}
	$effect(() => {
		if (!app.can('kitchen.view')) return;
		void days;
		void load();
		return app.onEvent('kitchen.', () => void load());
	});
	$effect(() => {
		if (!app.can('kitchen.view')) return;
		void loadRecipes().then(
			(list) => (recipes = list),
			() => (recipes = []),
		);
	});

	// Without the right to plan, a change is proposed and waits for approval.
	const mayPlan = $derived(app.access('kitchen.addToMealPlan') !== 'no');
	const mayUnplan = $derived(app.access('kitchen.removeMealPlanEntry') !== 'no');
	const suggestsPlan = $derived(app.access('kitchen.addToMealPlan') === 'suggest');
	// A meal someone asked to plan keeps its place while it waits for approval.
	const waitingNew = $derived(app.awaitedNew(['kitchen.addToMealPlan']));
	const waitingSlots = (date: string) =>
		MEAL_SLOTS.filter((slot) => waitingFor(waitingNew, date, slot).length > 0);
	const label = (date: string) =>
		formatDate(date, app.dateLocale(), { weekday: 'long', day: 'numeric', month: 'long' });
	/** A day's heading: the weekday and the day. */
	const columnLabel = (date: string) =>
		formatDate(date, app.dateLocale(), { weekday: 'short', day: 'numeric' });
	const rangeLabel = $derived(
		days[0] && days[6]
			? `${formatDate(days[0], app.dateLocale(), { day: 'numeric', month: 'short' })} – ${formatDate(days[6], app.dateLocale(), { day: 'numeric', month: 'short' })}`
			: '',
	);
	/** Under the title: how much of the week is planned, and what there is tonight. */
	const summary = $derived.by(() => {
		const line = meals.length ? t('plan_summary', { count: meals.length }) : t('plan_nothing');
		const tonight = meals.find((m) => m.date === today && m.slot === 'dinner');
		return tonight ? `${line} ${t('plan_tonight', { title: tonight.title })}` : line;
	});
	// The week's ingredients in one tap, while there is a shopping list to put them on. Lists may
	// be off or hidden from this person.
	let hasLists = $state(false);
	function readLists() {
		void loadShoppingLists().then(
			(lists) => (hasLists = lists.length > 0),
			() => (hasLists = false),
		);
	}
	$effect(() => {
		if (!app.can('kitchen.view')) return;
		readLists();
		return app.onEvent('core.features.', () => readLists());
	});
	/** The recipes still to be cooked in the shown week. */
	const toCook = $derived([
		...new Set(
			meals.flatMap((m) => (m.recipeId && (offset !== 0 || m.date >= today) ? [m.recipeId] : [])),
		),
	]);
	let buying = $state(false);
	async function planToShopping() {
		buying = true;
		const total: ShoppingOutcome = { added: 0, alreadyThere: 0, existing: [], unknownLines: [] };
		try {
			for (const id of toCook) {
				// A recipe put away since it was planned has nothing to add.
				const recipe = await loadRecipe(id).catch(() => null);
				const lines = recipe?.ingredients ?? [];
				for (let at = 0; at < lines.length; at += 50) {
					const result = await addToShopping(id, lines.slice(at, at + 50));
					total.added += result.added;
					total.alreadyThere += result.alreadyThere;
					total.unknownLines.push(...result.unknownLines);
				}
			}
			if (app.access('kitchen.addIngredientsToShopping') === 'suggest') app.sentForApproval();
			else app.toast(shoppingSummary(total, t).headline || t('shopping_nothing_new'));
		} catch {
			app.toast(t('shopping_error'));
		} finally {
			buying = false;
		}
	}

	// A narrow screen lists the days one under another: this week's past days start folded.
	let showEarlier = $state(false);
	const earlier = $derived(offset === 0 ? days.filter((d) => d < today).length : 0);
	const dayName = (date: string) =>
		date === today
			? t('today')
			: date === addDays(today, 1)
				? t('tomorrow')
				: formatDate(date, app.dateLocale(), { weekday: 'long' });
	const report = (outcome: Outcome, message?: string) => {
		if (outcome === 'drafted') app.sentForApproval();
		else if (message) app.toast(message);
	};

	let addingFor = $state<string | null>(null);
	let addingSlot = $state<MealSlot>('dinner');
	function openAdd(date: string, slot: MealSlot = 'dinner') {
		addingFor = date;
		addingSlot = slot;
	}
	async function remove(entry: MealEntry) {
		try {
			const { outcome, undo } = await removeMeal(entry.id);
			if (undo)
				app.toast(t('unplanned'), {
					label: app.t('app:draft_undo'),
					run: () => void planAgain(undo),
				});
			else report(outcome);
			await load();
		} catch {
			app.toast(t('error'));
		}
	}
	async function planAgain(meal: Parameters<typeof addMeal>[0]) {
		try {
			report(await addMeal(meal));
			await load();
		} catch {
			app.toast(t('error'));
		}
	}
</script>

{#snippet headAdd()}
	<Button class="max-md:size-11 max-md:p-0" onclick={() => openAdd(offset === 0 ? today : days[0]!)}
		><Plus class="size-4 max-md:size-5" aria-hidden="true" /><span class="max-md:sr-only"
			>{t('plan_meal')}</span
		></Button
	>
{/snippet}

<KitchenFrame
	tab="plan"
	title={wide.current ? rangeLabel : undefined}
	subtitle={summary}
	headerActions={mayPlan ? headAdd : undefined}
>
	<div class="flex flex-wrap items-center gap-2" role="group" aria-label={t('week_nav')}>
		<IconButton label={t('prev_week')} variant="outline" onclick={() => (offset -= 1)}
			><ChevronLeft /></IconButton
		>
		<!-- A wide window has the week as the page's title. -->
		<b
			class="min-w-32 text-center text-[0.9375rem] {wide.current ? 'sr-only' : ''}"
			aria-live="polite"
			data-testid="week-label">{rangeLabel}</b
		>
		<IconButton label={t('next_week')} variant="outline" onclick={() => (offset += 1)}
			><ChevronRight /></IconButton
		>
		{#if offset !== 0}
			<Button variant="outline" onclick={() => (offset = 0)}>{t('this_week')}</Button>
		{/if}
		{#if hasLists && toCook.length > 0 && app.access('kitchen.addIngredientsToShopping') !== 'no'}
			<Button variant="secondary" class="ms-auto" disabled={buying} onclick={planToShopping}>
				<ShoppingCart class="size-4" aria-hidden="true" />{t('plan_to_shopping')}
			</Button>
		{/if}
	</div>

	{#if loadError}<p class="text-attention font-semibold" role="alert">{t('error')}</p>{/if}

	{#if earlier > 0}
		<Button
			variant="ghost"
			class="justify-self-start xl:hidden"
			aria-expanded={showEarlier}
			onclick={() => (showEarlier = !showEarlier)}
		>
			<ChevronDown class="size-4 {showEarlier ? 'rotate-180' : ''}" aria-hidden="true" />{t(
				'earlier_days',
			)}
		</Button>
	{/if}

	<!-- Seven columns from 1280 px, a day after the other below. The panel covers the right side at 1024-1279. -->
	<ul class="week grid gap-x-2.5 gap-y-5 xl:grid-cols-7" data-testid="week-board">
		{#each days as date (date)}
			<li
				class="plan-day min-w-0 {offset === 0 && date < today && !showEarlier
					? 'max-xl:hidden'
					: ''}"
				class:today={date === today}
				aria-label={label(date)}
			>
				<div class="flex min-h-9 items-center gap-2">
					<h2 class="font-title flex min-w-0 items-baseline gap-2 text-[1.0625rem] font-bold">
						<span class="xl:hidden">{dayName(date)}</span>
						<span class="date max-xl:text-ink-soft max-xl:text-[0.9375rem] max-xl:font-medium"
							>{columnLabel(date)}</span
						>
					</h2>
					{#if mayPlan}
						<span class="ms-auto"
							><IconButton
								size="sm"
								label={t('plan_for', { date: label(date) })}
								onclick={() => openAdd(date)}><Plus /></IconButton
							></span
						>
					{/if}
				</div>
				<div class="slots">
					{#each slotLines(date, meals, waitingSlots(date)) as line (line.slot)}
						{#each line.meals as m (m.id)}
							<div class="slot filled" class:now={date === today && m.slot === 'dinner'}>
								<div class="flex items-start gap-1">
									<span class="name min-w-0 flex-1">{t(`slot_${m.slot}`)}</span>
									{#if mayUnplan}
										<button
											type="button"
											class="drop"
											aria-label={app.access('kitchen.removeMealPlanEntry') === 'suggest'
												? app.t('app:suggest_remove')
												: t('remove_meal', { title: m.title })}
											onclick={() => remove(m)}><X class="size-3.5" aria-hidden="true" /></button
										>
									{/if}
								</div>
								{#if m.recipeId}
									<a href="/kitchen/recipes/{m.recipeId}" class="meal hover:underline">{m.title}</a>
								{:else}
									<span class="meal">{m.title}</span>
								{/if}
							</div>
						{:else}
							<!-- An empty meal: tap to fill it. -->
							{#if waitingFor(waitingNew, date, line.slot).length}
								<!-- Said below: the meal that waits takes the place. -->
							{:else if mayPlan}
								<button
									type="button"
									class="slot empty"
									aria-label={t('plan_slot_on', {
										slot: t(`slot_${line.slot}`),
										date: label(date),
									})}
									onclick={() => openAdd(date, line.slot)}
								>
									<span class="name">{t(`slot_${line.slot}`)}</span>
									<span class="add">+ {t('plan_add')}</span>
								</button>
							{:else}
								<p class="slot empty">
									<span class="name">{t(`slot_${line.slot}`)}</span>
									<span class="add">{t('plan_nothing')}</span>
								</p>
							{/if}
						{/each}
						{#each waitingFor(waitingNew, date, line.slot) as waiting, i (waiting.change.draftId ?? i)}
							<div class="slot waiting" data-testid="awaiting-row">
								<span class="name">{t(`slot_${line.slot}`)}</span>
								<span class="meal"
									>{waiting.title || awaitingRowText(app, waiting.change).title}</span
								>
								<span class="name">{awaitingRowText(app, waiting.change).meta}</span>
							</div>
						{/each}
					{/each}
				</div>
			</li>
		{/each}
	</ul>
	{#if suggestsPlan}<p class="text-ink-soft text-sm">{t('plan_proposal_hint')}</p>{/if}
	<PlanPanel
		open={addingFor !== null}
		date={addingFor}
		mealSlot={addingSlot}
		{recipes}
		onPlan
		onclose={() => (addingFor = null)}
		onadded={() => void load()}
	/>
</KitchenFrame>

<style>
	/* Below seven columns a day's meals stand side by side; as columns they stack in a card. */
	.slots {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(6.5rem, 1fr));
		gap: 8px;
		align-content: start;
	}
	.slot {
		display: grid;
		align-content: start;
		gap: 2px;
		width: 100%;
		min-height: 4.5rem;
		min-width: 0;
		margin: 0;
		padding: 7px 8px;
		border: 1px solid var(--line);
		border-radius: 10px;
		background: var(--surface);
		color: var(--ink);
		font: inherit;
		text-align: start;
		overflow-wrap: anywhere;
	}
	button.slot {
		cursor: pointer;
	}
	.waiting {
		border-style: dashed;
		color: var(--ink-soft);
	}
	.filled {
		background: var(--tint);
		border-color: var(--tint);
	}
	.filled.now {
		background: var(--accent);
		border-color: var(--accent);
		color: var(--on-accent);
	}
	.name {
		font-size: 0.75rem;
		font-weight: 600;
		line-height: 1.3;
		color: var(--ink-soft);
	}
	.now .name {
		color: var(--on-accent);
	}
	.meal {
		font-size: 0.875rem;
		font-weight: 700;
		line-height: 1.25;
	}
	.add {
		font-size: 0.875rem;
		color: var(--ink-soft);
	}
	.drop {
		display: grid;
		place-items: center;
		width: 24px;
		height: 24px;
		margin: -3px -6px 0 -4px;
		border: 0;
		border-radius: 6px;
		background: none;
		color: inherit;
		opacity: 0.65;
		cursor: pointer;
	}
	.drop:hover {
		opacity: 1;
	}
	@media (pointer: coarse) {
		.drop {
			width: 36px;
			height: 36px;
			margin: -8px -8px -6px -10px;
			position: relative;
		}
		.drop::after {
			content: '';
			position: absolute;
			inset: -4px;
		}
	}
	button:focus-visible,
	a:focus-visible {
		outline: 2px solid var(--info);
		outline-offset: 2px;
	}
	@media (width >= 80rem) {
		.plan-day {
			display: flex;
			flex-direction: column;
			gap: 8px;
			padding: 8px;
			background: var(--surface);
			border: 1px solid var(--line);
			border-radius: var(--r-card);
		}
		.slots {
			grid-template-columns: minmax(0, 1fr);
		}
		.today .date {
			padding: 2px 8px;
			border-radius: 8px;
			background: var(--primary);
			color: var(--primary-foreground);
		}
	}
</style>
