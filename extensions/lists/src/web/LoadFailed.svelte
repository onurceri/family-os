<script lang="ts">
	import { Button } from '@famos/ui/button';
	import { Notice } from '@famos/ui/famos';
	import { useLists } from './i18n.js';

	/** A list that could not be read: says so and offers another try. */
	const { onretry }: { onretry: () => void } = $props();
	const { t } = useLists();
</script>

<div class="grid justify-items-start gap-2">
	<Notice tone="alert">{t('load_failed')}</Notice>
	<Button variant="outline" size="sm" onclick={onretry}>{t('load_retry')}</Button>
</div>
