<script lang="ts">
	import { unwrap } from '@famos/api-client';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { EmptyState, Notice, Page, PageHeader, Section, wide } from '@famos/ui/famos';
	import { ChevronLeft, ChevronRight, FileText, Search, X } from '@lucide/svelte';
	import { api } from '#lib/api.js';
	import { contributions, isAppPath } from '#lib/extensions.js';
	import { t, tDynamic } from '#lib/i18n.svelte.js';
	import { searchStatus } from '#lib/search-status.svelte.js';
	import { session } from '#lib/session.svelte.js';

	/**
	 * Search by meaning across what the family keeps (`/search?q=`). Results are what this person
	 * may see, each linking to its page. Search needs an embedding model; without one the page
	 * says so.
	 */
	type Result = {
		id: string;
		kind: string;
		extension: string;
		title: string;
		snippet: string;
		href: string | null;
	};

	const q = $derived(page.url.searchParams.get('q')?.trim() ?? '');
	let query = $state(page.url.searchParams.get('q') ?? '');
	let results = $state<{ q: string; items: Result[] } | null>(null);
	let failed = $state(false);
	let checked = $state(false);
	let input = $state<HTMLInputElement>();

	$effect(() => {
		void searchStatus.refresh().finally(() => (checked = true));
	});

	// The address is the search: Back and a shared link show the same results.
	let asked = 0;
	async function run(words: string) {
		const mine = ++asked;
		failed = false;
		if (words.length < 2) {
			results = null;
			return;
		}
		try {
			const found = unwrap(
				await api.GET('/api/v1/core/search', { params: { query: { q: words, limit: 10 } } }),
			).results;
			if (mine === asked) results = { q: words, items: found };
		} catch {
			if (mine !== asked) return;
			results = null;
			failed = true;
		}
	}
	$effect(() => {
		query = q;
		void run(q);
	});

	function submit(event: SubmitEvent) {
		event.preventDefault();
		const words = query.trim();
		if (words === q) void run(words);
		else
			void goto(words ? `/search?q=${encodeURIComponent(words)}` : '/search', {
				replace: true,
				reset: false,
			});
	}
	function clear() {
		query = '';
		void goto('/search', { replace: true, reset: false });
		input?.focus();
	}

	const label = (extension: string) => {
		const key = contributions.extension(extension)?.labelKey;
		return key ? tDynamic(key) : '';
	};
	/** The icon of the extension's page, else a paper. */
	const iconOf = (extension: string) =>
		contributions.nav.find((n) => n.id.startsWith(`${extension}.`) && n.icon)?.icon ?? FileText;
	const linkOf = (result: Result) =>
		result.href && isAppPath(result.href.split('?')[0] ?? '', session.disabledExtensions)
			? result.href
			: null;

	const status = $derived(
		results && results.items.length > 0
			? t('search_status', { count: results.items.length, q: results.q })
			: undefined,
	);
	const mayConfigure = $derived(session.can('core.ai.manage'));
</script>

<Page template="list">
	<div class="max-md:[--head-pull:0px]">
		<a
			href="/more"
			class="bg-shell text-shell-soft hover:text-on-shell focus-visible:ring-ring -mx-(--shell-x) -mt-(--shell-top) -mb-px flex min-h-11 items-center gap-1 px-3 pt-2 text-[0.9375rem] font-semibold outline-none focus-visible:ring-2 md:hidden"
		>
			<ChevronLeft class="size-5" aria-hidden="true" />{t('nav_more')}
		</a>
		<PageHeader title={t('search_title')} subtitle={status} />
	</div>

	{#if checked && !searchStatus.configured}
		<EmptyState art="generic" title={t('search_off_title')} hint={t('search_off')}>
			{#if mayConfigure}
				<a class="text-info font-semibold underline underline-offset-4" href="/settings/ai"
					>{t('search_off_action')}</a
				>
			{/if}
		</EmptyState>
	{:else}
		<div class="grid gap-5">
			<form role="search" onsubmit={submit}>
				<div
					class="bg-surface border-line focus-within:ring-ring flex min-h-13 items-center gap-3 rounded-2xl border ps-4 pe-2 focus-within:ring-2"
				>
					<Search class="text-ink-soft size-5 shrink-0" aria-hidden="true" />
					<!-- svelte-ignore a11y_autofocus -->
					<input
						bind:this={input}
						bind:value={query}
						type="search"
						autofocus={wide.current}
						autocomplete="off"
						enterkeyhint="search"
						maxlength="300"
						placeholder={t('search_placeholder')}
						aria-label={t('search_title')}
						class="placeholder:text-ink-soft min-w-0 flex-1 bg-transparent outline-none [&::-webkit-search-cancel-button]:hidden"
					/>
					{#if query}
						<button
							type="button"
							onclick={clear}
							aria-label={t('search_clear')}
							class="text-ink-soft hover:text-ink focus-visible:ring-ring grid size-10 shrink-0 place-items-center rounded-xl outline-none focus-visible:ring-2"
						>
							<X class="size-5" aria-hidden="true" />
						</button>
					{/if}
				</div>
			</form>

			<div class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_23.5rem]">
				<div class="grid min-w-0 gap-3" aria-live="polite">
					{#if failed}
						<p class="text-attention font-semibold" role="alert">{t('search_failed')}</p>
					{:else if results && results.items.length === 0}
						<p class="text-ink-soft" data-testid="search-none">{t('search_none')}</p>
					{:else if results}
						<Section label={t('search_results')} count={results.items.length}>
							<ul class="bg-surface border-line divide-line grid divide-y rounded-2xl border">
								{#each results.items as result (`${result.kind}:${result.id}`)}
									{@const href = linkOf(result)}
									{@const Icon = iconOf(result.extension)}
									<li class="min-w-0">
										<svelte:element
											this={href ? 'a' : 'div'}
											{...href ? { href } : {}}
											class="focus-visible:ring-ring flex min-h-15 items-center gap-3 px-4 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-inset"
											data-testid="search-result"
										>
											<span
												class="bg-tint text-primary grid size-[38px] shrink-0 place-items-center rounded-[11px]"
												><Icon class="size-5" aria-hidden="true" /></span
											>
											<span class="grid min-w-0 flex-1">
												<span class="leading-snug font-semibold wrap-anywhere">{result.title}</span>
												<span class="text-ink-soft line-clamp-2 text-sm wrap-anywhere"
													>{[label(result.extension), result.snippet]
														.filter(Boolean)
														.join(' · ')}</span
												>
											</span>
											{#if href}<ChevronRight
													class="text-ink-soft size-4 shrink-0"
													aria-hidden="true"
												/>{/if}
										</svelte:element>
									</li>
								{/each}
							</ul>
						</Section>
					{/if}
				</div>
				<div class="max-lg:order-last">
					<Notice>{t('search_scope')}</Notice>
				</div>
			</div>
		</div>
	{/if}
</Page>
