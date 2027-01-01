<script lang="ts">
	import { Pill } from '@famos/ui/famos';
	import { STYLES, type StyleId } from '@famos/ui/styles';
	import { Check } from '@lucide/svelte';
	import type { Snippet } from 'svelte';
	import { family } from '#lib/family.svelte.js';
	import { t } from '#lib/i18n.svelte.js';
	import StylePreview from '#lib/today/StylePreview.svelte';

	/**
	 * A Today style as a card: a picture of Today laid out that way, its name, what it is for
	 * and the actions the page gives it. The one in use has an ink ring.
	 */
	let {
		id,
		inUse = false,
		trying = false,
		familyDefault = false,
		actions,
	}: {
		id: StyleId;
		inUse?: boolean;
		trying?: boolean;
		familyDefault?: boolean;
		actions?: Snippet;
	} = $props();
</script>

<li
	class="bg-surface flex min-w-0 flex-col gap-3 rounded-[var(--r-card)] p-3 {inUse
		? 'shadow-[inset_0_0_0_2px_var(--ink)]'
		: trying
			? 'shadow-[inset_0_0_0_2px_var(--info)]'
			: 'shadow-[inset_0_0_0_1px_var(--line)]'}"
	data-testid="style-{id}"
	aria-current={inUse ? 'true' : undefined}
>
	<div class="overflow-hidden rounded-[var(--r-item)] border">
		{#key family.timeZone}<StylePreview style={id} />{/key}
	</div>
	<span class="px-0.5 text-[0.9375rem] font-bold">{t(STYLES[id].nameKey)}</span>
	{#if familyDefault || inUse}
		<div class="flex flex-wrap items-center gap-1.5 px-0.5">
			{#if familyDefault}<Pill>{t('appearance_family_badge')}</Pill>{/if}
			{#if inUse}
				<span data-testid="style-in-use">
					<Pill tone="now">
						{#snippet icon()}<Check aria-hidden="true" />{/snippet}
						{t('appearance_in_use')}
					</Pill>
				</span>
			{/if}
		</div>
	{/if}
	{#if actions}<div class="mt-auto flex flex-wrap items-center gap-2">{@render actions()}</div>{/if}
</li>
