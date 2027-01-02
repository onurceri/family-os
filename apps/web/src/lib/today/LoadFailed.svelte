<script lang="ts">
	import { Button } from '@famos/ui/button';
	import { t } from '#lib/i18n.svelte.js';

	/** Today could not read something: said, so that what is missing is not taken for nothing. */
	let { retry }: { retry: () => void } = $props();
</script>

<div
	class="bg-idle text-ink mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3"
	role="status"
	data-testid="today-load-failed"
>
	<p class="min-w-0 font-semibold">{t('home_load_failed')}</p>
	<Button variant="outline" onclick={retry}>{t('boot_failed_retry')}</Button>
</div>
