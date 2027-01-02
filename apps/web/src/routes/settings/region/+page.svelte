<script lang="ts">
	import {
		canonicalLocale,
		dateLocale,
		DAY_MS,
		defaultHourCycle,
		defaultTemperatureUnit,
		defaultWeekStart,
		isFormatLocale,
	} from '@famos/time';
	import { Button } from '@famos/ui/button';
	import { Input } from '@famos/ui/input';
	import {
		Card,
		Combobox,
		fieldAria,
		FieldError,
		Notice,
		Page,
		PageHeader,
		Segmented,
		SettingRow,
		SelectField,
	} from '@famos/ui/famos';
	import { api } from '#lib/api.js';
	import { type ActionFailure, runAction } from '#lib/run-action.js';
	import { browserFormatLocale, browserLocales, family } from '#lib/family.svelte.js';
	import { getLanguages, getLocale, t } from '#lib/i18n.svelte.js';
	import { regionOptions, startingFormatLocales, timeZoneOptions } from '#lib/region.js';
	import LoadFailed from '#lib/LoadFailed.svelte';
	import { timeError, timeOr } from '#lib/time-field.js';
	import LanguagesSection from './LanguagesSection.svelte';

	/**
	 * Language & region: the family language and the region formats, which are
	 * separate (the language only chooses words), then the language packs. Every choice is saved as
	 * soon as it is made.
	 */
	let formatLocale = $state(family.formatLocale);
	let weekStart = $state(family.weekStart);
	let hourCycle = $state<'h12' | 'h23'>(family.hourCycle);
	let temperatureUnit = $state<'celsius' | 'fahrenheit'>(family.temperatureUnit);
	let reminderTime = $state(family.reminderTime);
	let timeZone = $state(family.timeZone);
	let error = $state<string | null>(null);
	const showError = (failure: ActionFailure) => (error = failure.message);
	let familyName = $state(family.name ?? '');

	async function saveName() {
		error = null;
		const result = await runAction(
			api.POST('/api/v1/actions/core.setFamilyName', { body: { name: familyName } }),
			{ saved: t('family_name_saved'), onError: showError },
		);
		if (result.ok && result.data.status === 'applied') {
			familyName = result.data.output.name ?? '';
			family.name = result.data.output.name;
		}
	}

	const allZones = timeZoneOptions();
	const zoneValid = $derived(allZones.some((z) => z.value === timeZone));
	const zoneNow = $derived.by(() => {
		try {
			return new Intl.DateTimeFormat(shown, { timeStyle: 'short', timeZone, hourCycle }).format(
				new Date(),
			);
		} catch {
			return '';
		}
	});

	// Every region the browser knows, named in the reader's language; any valid BCP 47 tag is
	// accepted too, and the saved one and the browser's are always offered.
	const regions = $derived(
		regionOptions(getLocale(), startingFormatLocales(family.formatLocale, browserLocales())),
	);
	const valid = $derived(isFormatLocale(formatLocale));
	const tag = $derived(valid ? canonicalLocale(formatLocale) : family.formatLocale);
	/** Dates and times as they will be read: the reader's words, the chosen region's order. */
	const shown = $derived(dateLocale(getLocale(), tag, hourCycle));

	/** Takes the week, clock and temperature a region uses; the person can still change them. */
	function useRegionDefaults() {
		if (!valid) return;
		weekStart = defaultWeekStart(tag);
		hourCycle = defaultHourCycle(tag);
		temperatureUnit = defaultTemperatureUnit(tag);
	}

	// The day is over 12, so the order of day and month can be seen.
	const sample = Date.UTC(2026, 9, 18, 14, 30);
	const preview = $derived.by(() => {
		const date = new Intl.DateTimeFormat(shown, { dateStyle: 'full', timeZone: 'UTC' }).format(
			sample,
		);
		const time = new Intl.DateTimeFormat(shown, {
			hour: hourCycle === 'h12' ? 'numeric' : '2-digit',
			minute: '2-digit',
			hourCycle,
			timeZone: 'UTC',
		}).format(sample);
		const number = new Intl.NumberFormat(tag).format(1234.56);
		const temperature = new Intl.NumberFormat(tag, {
			style: 'unit',
			unit: temperatureUnit,
		}).format(temperatureUnit === 'celsius' ? 21 : 70);
		return t('region_preview_parts', { date, time, number, temperature });
	});
	/** The all-numeric form, where day-month order differs the most between regions. */
	const numericDate = $derived(
		new Intl.DateTimeFormat(tag, {
			day: '2-digit',
			month: '2-digit',
			year: 'numeric',
			timeZone: 'UTC',
		}).format(sample),
	);
	/** Monday, Saturday and Sunday are the usual first days; the current one is always offered. */
	const weekOptions = $derived.by(() => {
		const monday = Date.UTC(2026, 0, 5, 12);
		const fmt = new Intl.DateTimeFormat(shown, { weekday: 'short', timeZone: 'UTC' });
		const day = (n: number) => ({
			value: String(n),
			label: fmt.format(monday + (n - 1) * DAY_MS),
		});
		const days = [1, 6, 7];
		if (!days.includes(weekStart)) days.push(weekStart);
		return days.toSorted((a, b) => a - b).map(day);
	});

	/** Saves every region setting; called after each change. */
	async function save() {
		if (!valid || !zoneValid) return;
		error = null;
		const result = await runAction(
			api.POST('/api/v1/actions/core.updateFamilySettings', {
				body: {
					timeZone,
					formatLocale: tag,
					weekStart,
					hourCycle,
					temperatureUnit,
					// An emptied reminder time is not a setting: the saved one goes, so the rest still saves.
					reminderTime: timeOr(reminderTime, family.reminderTime),
				},
			}),
			{ saved: t('region_saved'), onError: showError },
		);
		if (result.ok && result.data.status === 'applied') {
			family.apply(result.data.output);
			family.timeZone = result.data.output.timeZone;
			formatLocale = result.data.output.formatLocale;
		}
	}

	async function chooseFamilyLanguage(locale: string) {
		error = null;
		const result = await runAction(
			api.POST('/api/v1/actions/core.updateFamilySettings', { body: { locale } }),
			{ saved: t('languages_saved'), onError: showError },
		);
		if (result.ok && result.data.status === 'applied') family.locale = result.data.output.locale;
	}

	function useBrowser() {
		formatLocale = browserFormatLocale();
		useRegionDefaults();
		void save();
	}
</script>

<Page template="settings">
	<PageHeader title={t('nav_language_region')} />

	<!-- Without the saved settings the fields would show the browser's own, and save them. -->
	{#if !family.loaded && family.settingsFailed}
		<LoadFailed />
	{:else}
		<div class="grid gap-7">
			<Notice>
				<span class="font-bold">{t('region_preview')}</span> ·
				<span data-testid="region-preview">{preview}</span>
				<span class="sr-only" data-testid="region-numeric-date">{numericDate}</span>
			</Notice>

			<div class="grid gap-3">
				<Card rows>
					<SettingRow label={t('family_name')} for="family-name" hint={t('family_name_hint')}>
						{#snippet control()}
							<Input
								id="family-name"
								bind:value={familyName}
								maxlength={60}
								autocomplete="off"
								onchange={() => void saveName()}
							/>
						{/snippet}
					</SettingRow>

					<SettingRow
						label={t('languages_family_default')}
						for="family-language"
						hint={t('languages_family_default_hint')}
					>
						{#snippet control()}
							<SelectField
								id="family-language"
								value={family.locale}
								onchange={(e) => chooseFamilyLanguage(e.currentTarget.value)}
							>
								{#each getLanguages() as language (language.code)}
									<option value={language.code} lang={language.code}>{language.nativeName}</option>
								{/each}
							</SelectField>
						{/snippet}
					</SettingRow>

					<SettingRow
						label={t('region_time_zone')}
						for="time-zone"
						hint={`${t('region_time_zone_hint')} ${t('region_time_zone_now', { time: zoneNow })}`}
					>
						{#snippet control()}
							<Combobox
								id="time-zone"
								bind:value={timeZone}
								options={allZones}
								onpick={() => void save()}
								onchange={() => void save()}
								invalid={!zoneValid}
								placeholder={t('region_time_zone_search')}
								max={80}
							/>
						{/snippet}
					</SettingRow>

					<SettingRow
						label={t('region_locale')}
						for="format-locale"
						hint={valid ? t('region_locale_hint') : t('region_locale_invalid')}
					>
						{#snippet control()}
							<div class="grid gap-1">
								<Combobox
									id="format-locale"
									bind:value={formatLocale}
									options={regions}
									named
									placeholder={t('region_locale_search')}
									max={300}
									onpick={() => {
										useRegionDefaults();
										void save();
									}}
									onchange={() => {
										useRegionDefaults();
										void save();
									}}
									invalid={!valid}
								/>
								<Button
									type="button"
									variant="ghost"
									size="sm"
									class="justify-self-start"
									onclick={useBrowser}>{t('region_use_browser')}</Button
								>
							</div>
						{/snippet}
					</SettingRow>

					<SettingRow label={t('region_week_start')}>
						{#snippet control()}
							<Segmented
								grow
								label={t('region_week_start')}
								options={weekOptions}
								value={String(weekStart)}
								onchange={(v) => {
									weekStart = Number(v);
									void save();
								}}
							/>
						{/snippet}
					</SettingRow>

					<SettingRow label={t('region_hour_cycle')}>
						{#snippet control()}
							<Segmented
								grow
								label={t('region_hour_cycle')}
								options={[
									{ value: 'h23', label: t('region_hour_24_short') },
									{ value: 'h12', label: t('region_hour_12_short') },
								]}
								value={hourCycle}
								onchange={(v) => {
									hourCycle = v as 'h12' | 'h23';
									void save();
								}}
							/>
						{/snippet}
					</SettingRow>

					<SettingRow
						label={t('region_reminder_time')}
						for="reminder-time"
						hint={t('region_reminder_time_hint')}
					>
						{#snippet control()}
							<div class="grid justify-items-start gap-1">
								<Input
									id="reminder-time"
									type="time"
									class="w-auto"
									bind:value={reminderTime}
									onchange={() => {
										if (reminderTime) void save();
									}}
									{...fieldAria(timeError(reminderTime), 'reminder-time')}
								/>
								<FieldError for="reminder-time" error={timeError(reminderTime)} />
							</div>
						{/snippet}
					</SettingRow>

					<SettingRow label={t('region_temperature')}>
						{#snippet control()}
							<Segmented
								grow
								label={t('region_temperature')}
								options={[
									{ value: 'celsius', label: '°C' },
									{ value: 'fahrenheit', label: '°F' },
								]}
								value={temperatureUnit}
								onchange={(v) => {
									temperatureUnit = v as 'celsius' | 'fahrenheit';
									void save();
								}}
							/>
						{/snippet}
					</SettingRow>
				</Card>
				<p class="text-ink-soft px-1 text-[0.8125rem]">{t('settings_saved_as_you_go')}</p>
				{#if error}<p class="text-attention font-semibold" role="alert">{error}</p>{/if}
			</div>

			<LanguagesSection />
		</div>
	{/if}
</Page>
