<script lang="ts">
	import { useBattery } from './i18n.js';
	import { SETTINGS_PATH } from './paths.js';

	/** Settings, Devices and displays: where screens show the battery level has a page of its own. */
	const { t } = useBattery();
</script>

<p class="text-ink-soft px-1 text-sm" data-testid="battery-link">
	{t('devices_line')}
	<a class="text-info font-semibold underline underline-offset-2" href={SETTINGS_PATH}>{t('nav')}</a
	>
</p>
