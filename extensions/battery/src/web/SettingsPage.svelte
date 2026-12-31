<script lang="ts">
	import { Card, Page, PageHeader, Section, SwitchRow } from '@famos/ui/famos';
	import type { BatterySettings } from '../contract/index.js';
	import { loadSettings, saveSettings } from './data.js';
	import { useBattery } from './i18n.js';

	/**
	 * Settings, Family, Battery level: where screens show it besides Today, saved as you go, and
	 * what it needs. Which screens show it is ticked under Devices and displays.
	 */
	const { app, t } = useBattery();

	let settings = $state<BatterySettings | null>(null);
	let failed = $state(false);

	async function load() {
		try {
			settings = await loadSettings();
		} catch {
			failed = true;
		}
	}
	$effect(() => {
		if (!app.can('battery.manage')) return;
		void load();
		return app.onEvent('battery.', () => void load());
	});

	async function change(key: keyof BatterySettings, on: boolean) {
		if (!settings) return;
		failed = false;
		const next = { ...settings, [key]: on };
		settings = next;
		try {
			await saveSettings(next);
			app.toast(t('saved'));
		} catch {
			failed = true;
			await load();
		}
	}

	const switches = [
		{ key: 'pages', label: 'on_pages', hint: 'on_pages_hint' },
		{ key: 'slideshow', label: 'on_slideshow', hint: 'on_slideshow_hint' },
		{ key: 'asleep', label: 'on_asleep', hint: 'on_asleep_hint' },
	] as const;
</script>

<Page template="settings">
	<PageHeader title={t('nav')} />

	<div class="grid gap-7">
		{#if app.can('battery.manage') && settings}
			<Section label={t('where_title')}>
				<p class="text-ink-soft px-1 text-sm">{t('where_intro')}</p>
				<Card rows>
					{#each switches as item (item.key)}
						<SwitchRow
							id="battery-{item.key}"
							label={t(item.label)}
							hint={t(item.hint)}
							checked={settings[item.key]}
							onchange={(on) => void change(item.key, on)}
						/>
					{/each}
				</Card>
			</Section>
		{/if}
		{#if failed}<p class="text-attention text-sm font-semibold" role="alert">{t('error')}</p>{/if}
		<Section label={t('needs_title')}>
			<div class="text-ink-soft grid gap-2 px-1 text-sm">
				<p>{t('needs_browser')}</p>
				<p>{t('needs_battery')}</p>
				<p>
					{t('screens_line')}
					<a class="text-info font-semibold underline underline-offset-2" href="/settings/devices"
						>{t('screens_link')}</a
					>
				</p>
			</div>
		</Section>
	</div>
</Page>
