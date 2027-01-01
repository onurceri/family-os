<script lang="ts">
	import { TodaySection } from '@famos/ui/famos';
	import type { SlotProps } from '@famos/ui/slots';
	import { ChevronRight, Sparkles } from '@lucide/svelte';
	import { useAssistant } from './i18n.js';

	/** Today, the foot of the page: one tap to the assistant, cursor ready in its message box. */
	let { report }: SlotProps['dashboard.card'] = $props();
	const { t } = useAssistant();
	$effect(() => report({ count: 1, quietKey: '' }));
</script>

<TodaySection title={t('nav')}>
	<a
		href="/assistant?ask=1"
		class="bg-surface shadow-lit focus-visible:ring-ring flex min-h-14 items-center gap-3 rounded-[var(--r-item)] px-2.5 py-1.5 focus-visible:ring-2 focus-visible:outline-none"
	>
		<span
			class="bg-tint text-primary grid size-9 shrink-0 place-items-center rounded-full"
			aria-hidden="true"><Sparkles class="size-5" /></span
		>
		<span class="grid min-w-0 flex-1 gap-0.5">
			<b class="text-[0.9375rem] leading-snug font-semibold">{t('ask')}</b>
			<small class="text-ink-soft truncate text-[0.8125rem] leading-snug">{t('ask_hint')}</small>
		</span>
		<ChevronRight class="text-ink-soft size-4 shrink-0 rtl:-scale-x-100" aria-hidden="true" />
	</a>
</TodaySection>
