<script lang="ts">
	import { goto } from '$app/navigation';
	import { Search } from '@lucide/svelte';
	import { t, tDynamic } from '#lib/i18n.svelte.js';
	import { type NavItem, type NavModel, settingsOwner } from '#lib/nav.js';
	import { filterSettings } from '#lib/settings-search.js';

	/**
	 * The settings list, on windows 1024 px wide and more: a pane beside the app sidebar while a
	 * settings page is open, with the title, a search that filters the rows (Enter opens the first
	 * match, "/" focuses it) and the groups You, Family, AI and System.
	 */
	let {
		nav,
		current,
	}: {
		nav: NavModel;
		/** The path of the open page. */
		current: string;
	} = $props();

	const label = (item: NavItem) =>
		item.labelKey.includes(':') ? tDynamic(item.labelKey) : tDynamic(`app:${item.labelKey}`);
	/** Other words that find a row, from the catalog (`<label key>_words`); most extensions have none. */
	const words = (item: NavItem) => {
		const key = `${item.labelKey.includes(':') ? item.labelKey : `app:${item.labelKey}`}_words`;
		const found = tDynamic(key);
		return found === key ? '' : found;
	};
	const sectionTitle = (section: string) => tDynamic(`app:settings_section_${section}`);

	let query = $state('');
	let input = $state<HTMLInputElement>();

	const groups = $derived(filterSettings(nav.settings, query, label, words));
	const first = $derived(groups[0]?.items[0]);

	/** The row of the open page: the longest path that is the page or a parent of it. */
	const activeId = $derived(
		settingsOwner(
			nav.settings.flatMap((s) => s.items),
			current,
		)?.id,
	);

	// A row below the fold (the System group on a short window) scrolls into view when it opens.
	let listEl = $state<HTMLElement>();
	$effect(() => {
		void activeId;
		listEl?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' });
	});

	function onSearchKey(e: KeyboardEvent) {
		if (e.key === 'Enter' && first) {
			e.preventDefault();
			void goto(first.path);
			query = '';
			input?.blur();
		} else if (e.key === 'Escape') {
			if (query) e.stopPropagation();
			query = '';
			input?.blur();
		}
	}
	// "/" jumps to the field when no input has focus.
	function onkeydown(e: KeyboardEvent) {
		if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
		const el = document.activeElement as HTMLElement | null;
		if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
		if (!input || input.offsetParent === null) return;
		e.preventDefault();
		input.focus();
	}
</script>

<svelte:window {onkeydown} />

<nav
	aria-label={t('settings_title')}
	data-testid="settings-pane"
	class="bg-surface border-line h-viewport sticky top-0 z-20 hidden min-w-0 flex-col border-r px-3.5 pt-8.5 lg:flex"
>
	<div class="shrink-0">
		<h2 class="font-title px-2.5 text-2xl leading-tight font-bold">
			{t('settings_title')}
		</h2>
		<div
			class="bg-idle text-ink focus-within:ring-ring mt-3.5 flex min-h-10 items-center gap-2 rounded-xl px-3 focus-within:ring-2"
		>
			<Search class="text-ink-soft size-4 shrink-0" aria-hidden="true" />
			<input
				bind:this={input}
				bind:value={query}
				type="search"
				autocomplete="off"
				placeholder={t('settings_search')}
				aria-label={t('settings_search')}
				onkeydown={onSearchKey}
				class="placeholder:text-ink-soft min-w-0 flex-1 bg-transparent text-sm outline-none [&::-webkit-search-cancel-button]:hidden"
			/>
			{#if !query}
				<kbd
					class="text-ink-soft border-line rounded-md border px-1.5 text-[0.6875rem] leading-5 font-bold"
					aria-hidden="true">/</kbd
				>
			{/if}
		</div>
	</div>

	<div bind:this={listEl} class="-mx-1 mt-1 min-h-0 flex-1 overflow-y-auto px-1 pb-5">
		{#each groups as group (group.section)}
			<section class="grid min-w-0 gap-px" aria-labelledby="settings-group-{group.section}">
				<h3
					id="settings-group-{group.section}"
					class="text-ink-soft px-2.5 pt-3.5 pb-1.5 text-[0.84375rem] font-semibold"
				>
					{sectionTitle(group.section)}
				</h3>
				{#each group.items as item (item.id)}
					{@const active = item.id === activeId}
					<a
						href={item.path}
						aria-current={active ? 'page' : undefined}
						class="focus-visible:ring-ring flex min-h-9.5 min-w-0 items-center gap-3 rounded-xl px-2.5 py-1 text-[0.9375rem] outline-none focus-visible:ring-2 focus-visible:ring-inset {active
							? 'bg-tint font-semibold'
							: 'hover:bg-idle/55 font-medium'}"
					>
						{#if item.icon}<item.icon
								class="size-[18px] shrink-0 {active ? 'text-primary' : 'text-ink-soft'}"
								aria-hidden="true"
							/>{/if}
						<span class="min-w-0 leading-tight wrap-anywhere hyphens-auto">{label(item)}</span>
					</a>
				{/each}
			</section>
		{:else}
			<p class="text-ink-soft mt-3 px-2.5 text-sm" data-testid="settings-none">
				{t('settings_search_none')}
			</p>
		{/each}
	</div>
</nav>
