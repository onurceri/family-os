<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { Page, PageHeader, wide } from '@famos/ui/famos';
	import { SETTINGS_SECTIONS, type SettingsSection } from '@famos/ui/slots';
	import { ChevronRight } from '@lucide/svelte';
	import { tDynamic } from '#lib/i18n.svelte.js';
	import { buildNav, type NavItem } from '#lib/nav.js';
	import { session } from '#lib/session.svelte.js';

	/**
	 * One group of settings as a page of rows, for phones and tablets: More → Family → Members.
	 * On a wide window the group's first page opens instead.
	 */
	const nav = $derived(
		buildNav((capability) => session.can(capability), session.disabledExtensions),
	);
	const section = $derived(
		SETTINGS_SECTIONS.find((s) => s === page.params.section) as SettingsSection | undefined,
	);
	const items = $derived(nav.settings.find((s) => s.section === section)?.items ?? []);

	$effect(() => {
		if (session.status !== 'ready') return;
		if (!section || items.length === 0) void goto('/more', { replace: true });
		else if (wide.current) void goto(items[0]?.path ?? '/more', { replace: true });
	});

	const label = (item: NavItem) =>
		item.labelKey.includes(':') ? tDynamic(item.labelKey) : tDynamic(`app:${item.labelKey}`);
</script>

<Page template="settings">
	{#if section && !wide.current}
		<PageHeader
			title={tDynamic(`app:settings_section_${section}`)}
			subtitle={tDynamic(`app:settings_section_${section}_hint`)}
		/>
		<ul class="bg-surface border-line grid max-w-xl divide-y overflow-hidden rounded-2xl border">
			{#each items as item (item.id)}
				<li>
					<a
						href={item.path}
						class="focus-visible:ring-ring flex min-h-15 items-center gap-3 px-4 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-inset"
					>
						{#if item.icon}<span
								class="bg-tint text-primary grid size-[38px] shrink-0 place-items-center rounded-[11px]"
								><item.icon class="size-5" aria-hidden="true" /></span
							>{/if}
						<span class="min-w-0 flex-1 truncate text-[0.9375rem] font-semibold">{label(item)}</span
						>
						<ChevronRight class="text-ink-soft size-4 shrink-0" aria-hidden="true" />
					</a>
				</li>
			{/each}
		</ul>
	{/if}
</Page>
