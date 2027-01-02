<script lang="ts">
	import { Button } from '@famos/ui/button';
	import { EmptyState } from '@famos/ui/famos';
	import { t } from '#lib/i18n.svelte.js';

	/** In place of a page's content when what it shows could not be read: never as if empty. */
</script>

<EmptyState art="cloud" off title={t('page_load_failed_title')} hint={t('page_load_failed_hint')}>
	<Button variant="primary" onclick={() => location.reload()}>{t('extensions_reload')}</Button>
</EmptyState>
