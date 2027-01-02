<script lang="ts">
	import { Button } from '@famos/ui/button';
	import {
		Chip,
		EmptyState,
		focusFirstInvalid,
		IconButton,
		ItemList,
		ListDetail,
		SidePanel,
		ViewOnly,
		wide,
		openPath,
	} from '@famos/ui/famos';
	import { todayIn, weekOf } from '@famos/time';
	import { CalendarPlus, CookingPot, Plus, Search } from '@lucide/svelte';
	import type { Snippet } from 'svelte';
	import type { RecipeSummary } from '../contract/index.js';
	import { createRecipe, loadMeals, loadRecipes, recipePhotoUrl } from './data.js';
	import { emptyRecipe, type RecipeFormValue, toFields, validate } from './form.js';
	import { useKitchen } from './i18n.js';
	import KitchenFrame from './KitchenFrame.svelte';
	import PlanPanel from './PlanPanel.svelte';
	import RecipeForm from './RecipeForm.svelte';

	/**
	 * The Recipes tab: search, labels as chips, the recipes as rows, typing one in. On wide windows
	 * the recipes sit in a column and the chosen one (`detail`, from the recipe page) opens on the
	 * right; with one recipe, that recipe is the page.
	 */
	let { selectedId = '', detail: selectedDetail }: { selectedId?: string; detail?: Snippet } =
		$props();
	const { app, t } = useKitchen();

	let all = $state<RecipeSummary[]>([]);
	let q = $state('');
	let tag = $state('');
	let loaded = $state(false);
	let loadError = $state(false);
	let planned = $state(0);
	async function loadPlanned() {
		const days = weekOf(todayIn(app.timeZone(), Date.now()), app.weekStart());
		const [first = '', last = ''] = [days[0], days[6]];
		planned = await loadMeals(first, last).then(
			(meals) => meals.length,
			() => 0,
		);
	}
	async function load() {
		void loadPlanned();
		try {
			all = await loadRecipes();
			loadError = false;
		} catch {
			loadError = true;
		} finally {
			loaded = true;
		}
	}
	$effect(() => {
		if (!app.can('kitchen.view')) return;
		void load();
		return app.onEvent('kitchen.', () => void load());
	});

	// Without the right to add, a recipe is proposed and waits for approval.
	const mayAdd = $derived(app.access('kitchen.createRecipe') !== 'no');
	const mayPlan = $derived(app.access('kitchen.addToMealPlan') !== 'no');
	const tags = $derived(
		[...new Set(all.flatMap((r) => r.tags))].toSorted((a, b) => a.localeCompare(b)),
	);
	const shown = $derived(
		all
			.filter(
				(r) => !q.trim() || r.title.toLocaleLowerCase().includes(q.trim().toLocaleLowerCase()),
			)
			.filter((r) => !tag || r.tags.some((x) => x.toLocaleLowerCase() === tag.toLocaleLowerCase())),
	);
	let mode = $state<'none' | 'add'>('none');
	let form = $state<RecipeFormValue>(emptyRecipe());
	let baseline = $state('');
	const dirty = $derived(mode === 'add' && JSON.stringify(form) !== baseline);
	let formEl = $state<HTMLFormElement>();
	let showErrors = $state(false);
	let busy = $state(false);
	const errors = $derived(showErrors ? validate(form) : {});
	const empty = $derived(loaded && !loadError && all.length === 0);
	/** Under the title: how many recipes there are, and how much of this week is planned. */
	const status = $derived(
		all.length === 0
			? empty && mayAdd
				? t('empty_recipes')
				: undefined
			: [
					t('recipes_count', { count: all.length }),
					planned ? t('plan_summary', { count: planned }) : '',
				]
					.filter(Boolean)
					.join(' '),
	);
	// From 1024 px the recipes are a pane beside the chosen one, which then holds the title.
	const paned = $derived(wide.current && !empty && (Boolean(selectedDetail) || all.length > 0));

	function openAdd(title = '') {
		form = { ...emptyRecipe(), title };
		baseline = JSON.stringify(form);
		showErrors = false;
		mode = 'add';
	}
	async function submit(event: SubmitEvent) {
		event.preventDefault();
		showErrors = true;
		if (Object.keys(validate(form)).length) {
			void focusFirstInvalid(event.currentTarget);
			return;
		}
		busy = true;
		try {
			const { outcome, id } = await createRecipe(toFields(form));
			if (outcome === 'drafted') app.sentForApproval();
			else app.toast(t('saved'));
			mode = 'none';
			if (id) openPath(`/kitchen/recipes/${id}`);
			else await load();
		} catch {
			app.toast(t('error'));
		} finally {
			busy = false;
		}
	}

	// Planning a recipe straight from its row.
	let planning = $state<RecipeSummary | null>(null);

	const meta = (r: RecipeSummary) =>
		[
			r.servings ? t('servings_short', { servings: r.servings }) : '',
			r.totalMinutes ? t('minutes_short', { count: r.totalMinutes }) : '',
		]
			.filter(Boolean)
			.join(' · ');
</script>

{#snippet planButton(item: { recipe: RecipeSummary })}
	<IconButton
		size="sm"
		label={t('plan_recipe_named', { title: item.recipe.title })}
		onclick={() => (planning = item.recipe)}><CalendarPlus /></IconButton
	>
{/snippet}

{#snippet listBody()}
	{#if all.length > 1}
		<div class="mb-4 grid gap-3">
			<label class="bg-idle text-ink-soft flex h-[var(--ctl)] items-center gap-2 rounded-full px-4">
				<Search class="size-[18px] shrink-0" aria-hidden="true" />
				<span class="sr-only">{t('search')}</span>
				<input
					bind:value={q}
					type="search"
					placeholder={t('search')}
					autocomplete="off"
					class="text-ink min-w-0 flex-1 bg-transparent text-[0.9375rem] outline-none"
				/>
			</label>
			{#if tags.length}
				<div class="flex flex-wrap gap-1.5" role="group" aria-label={t('tag_filter')}>
					{#each tags as x (x)}
						<Chip on={tag === x} onclick={() => (tag = tag === x ? '' : x)}>{x}</Chip>
					{/each}
				</div>
			{/if}
		</div>
	{/if}

	{#if loadError}
		<p class="text-attention font-semibold" role="alert">{t('error')}</p>
	{:else if loaded && shown.length === 0 && all.length > 0}
		<p class="text-ink-soft">{t('no_match')}</p>
	{/if}

	<ItemList
		items={shown.map((r) => ({
			id: r.id,
			href: `/kitchen/recipes/${r.id}`,
			title: r.title,
			meta: meta(r) || undefined,
			recipe: r,
		}))}
		selected={selectedId}
		action={mayPlan ? planButton : undefined}
	>
		{#snippet lead(item)}
			{#if item.recipe.hasPhoto}
				<img src={recipePhotoUrl(item.id, item.recipe.updatedAt)} alt="" loading="lazy" />
			{:else}
				<CookingPot />
			{/if}
		{/snippet}
	</ItemList>
{/snippet}

{#snippet add()}
	{#if mayAdd}
		<Button class="max-md:size-11 max-md:p-0" onclick={() => openAdd()}>
			<Plus class="size-4" aria-hidden="true" />
			<span class="max-md:sr-only">{t('add_recipe')}</span>
		</Button>
	{:else if !mayPlan}
		<ViewOnly />
	{/if}
{/snippet}

{#snippet paneAdd()}
	{#if mayAdd}
		<IconButton variant="outline" label={t('add_recipe')} onclick={() => openAdd()}
			><Plus /></IconButton
		>
	{:else if !mayPlan}
		<ViewOnly />
	{/if}
{/snippet}

<SidePanel
	open={mode === 'add'}
	title={t('form_title')}
	closeLabel={t('close')}
	cancelLabel={t('cancel')}
	saveLabel={t('save')}
	saveDisabled={busy}
	onsave={() => formEl?.requestSubmit()}
	approval={app.approval('kitchen.createRecipe')}
	onclose={() => (mode = 'none')}
	{dirty}
	discard={{
		title: t('discard_title'),
		description: t('discard_hint'),
		keep: t('discard_keep'),
		discard: t('discard_confirm'),
	}}
>
	<form bind:this={formEl} onsubmit={submit} class="grid gap-4" aria-label={t('form_title')}>
		<RecipeForm bind:value={form} {errors} idPrefix="new-recipe" />
	</form>
</SidePanel>

<PlanPanel open={planning !== null} recipe={planning} onclose={() => (planning = null)} />

<KitchenFrame tab="recipes" subtitle={status} headerActions={empty ? undefined : add} bare={paned}>
	{#snippet children(tabs)}
		<ListDetail
			title={paned ? t('title') : undefined}
			subtitle={paned ? status : undefined}
			paneActions={paneAdd}
			paneTop={tabs}
			selected={!!selectedDetail}
			first={all[0] ? `/kitchen/recipes/${all[0].id}` : undefined}
		>
			{#snippet list()}
				{#if empty}
					<EmptyState
						art="kitchen"
						title={mayAdd ? t('empty_recipes_title') : t('empty_recipes')}
						hint={mayAdd ? t('empty_recipes_hint') : undefined}
						startersTitle={t('starters_title')}
						starters={mayAdd
							? (['pasta', 'soup', 'breakfast'] as const).map((dish) => ({
									label: t(`starter_${dish}`),
									onclick: () => openAdd(t(`starter_${dish}`)),
								}))
							: []}
					>
						{#if mayAdd}
							<Button onclick={() => openAdd()}><Plus class="size-4" />{t('add_recipe')}</Button>
						{/if}
					</EmptyState>
				{:else}
					{@render listBody()}
				{/if}
			{/snippet}
			{#snippet detail()}{#if selectedDetail}{@render selectedDetail()}{/if}{/snippet}
		</ListDetail>
	{/snippet}
</KitchenFrame>
