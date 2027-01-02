<script lang="ts">
	import { Button } from '@famos/ui/button';
	import {
		Card,
		ConfirmButton,
		Page,
		PageHeader,
		Section,
		SettingRow,
		SidePanel,
		SelectField,
		fieldAria,
		FieldError,
		focusFirstInvalid,
	} from '@famos/ui/famos';
	import { Input } from '@famos/ui/input';
	import { Label } from '@famos/ui/label';
	import { DEFAULT_STYLE, STYLE_IDS, STYLES, type StyleId } from '@famos/ui/styles';
	import { Plus } from '@lucide/svelte';
	import { onDestroy, untrack } from 'svelte';
	import { api } from '#lib/api.js';
	import { isHttpsAddress, packReason } from '#lib/pack-problem.js';
	import { appearance, type Theme } from '#lib/appearance.svelte.js';
	import { tDynamic, t } from '#lib/i18n.svelte.js';
	import { type Answer, runAction } from '#lib/run-action.js';
	import { onEvent } from '#lib/realtime.js';
	import { session } from '#lib/session.svelte.js';
	import { TEXT_SIZES, type TextSize } from '#lib/text-size.js';
	import { toasts } from '#lib/toast.svelte.js';
	import StyleTile from '#lib/StyleTile.svelte';
	import ThemeTile from '#lib/ThemeTile.svelte';
	import type { TodayLayout } from '#lib/today/layout.js';
	import TodayArrangeColumns from '#lib/today/TodayArrangeColumns.svelte';
	import TodayBlocksList from '#lib/today/TodayBlocksList.svelte';
	import { availableTodayBlocks, unitSource } from '#lib/today/today-data.svelte.js';
	import PackRefusal from '../PackRefusal.svelte';

	/**
	 * Theme: the family's default style and
	 * theme, the style and theme each display uses, and adding a theme pack from a file or an
	 * address.
	 */
	type Fetch = {
		status: 'fetching' | 'done' | 'failed';
		url: string;
		problem?: { code: 'unreachable' | 'not_a_pack' | 'refused'; detail: string | null } | null;
	} | null;
	type Display = { id: string; name: string };

	/** Why the last fetch failed, in words; a state kept from before problems were coded has none. */
	function fetchProblem(state: NonNullable<Fetch>): string {
		const problem = state.problem;
		if (!problem) return t('appearance_fetch_failed', { reason: t('error_generic') });
		return problem.code === 'refused' && problem.detail
			? t('appearance_fetch_refused', {
					reason: tDynamic(`app:pack_reason_${packReason(problem.detail)}`),
				})
			: t(`appearance_fetch_${problem.code}` as 'appearance_fetch_unreachable');
	}

	let adding = $state(false);
	let url = $state('');
	/** The server's words for a pack file it refused. */
	let refused = $state<string | null>(null);
	// An address without https is said under the field, from the first Install on.
	let urlTried = $state(false);
	const urlError = $derived(
		urlTried && url !== '' && !isHttpsAddress(url) ? 'app:pack_url_https' : undefined,
	);
	let busy = $state(false);
	let error = $state<string | null>(null);
	let addError = $state<string | null>(null);
	let fetchState = $state<Fetch>(null);
	/** The address being fetched for this page; its outcome is said here, wherever the panel is. */
	let awaited = $state<string | null>(null);
	$effect(() => {
		const state = fetchState;
		if (awaited === null || state?.url !== awaited || state.status === 'fetching') return;
		awaited = null;
		if (state.status === 'done') {
			toasts.show(t('appearance_fetch_done'));
			url = '';
			adding = false;
		} else if (!untrack(() => adding)) toasts.show(fetchProblem(state));
	});
	let displays = $state<Display[]>([]);
	/** The theme chosen per display (display id → theme id). */
	let displayThemes = $state<Record<string, string>>({});
	/** The style chosen per display (display id → style id). */
	let displayStyles = $state<Record<string, StyleId>>({});
	/** The text size chosen per display (display id → size); missing is normal. */
	let displaySizes = $state<Record<string, TextSize>>({});
	/** What each display's Today hides (display id → block ids); missing follows the family. */
	let displayHidden = $state<Record<string, string[]>>({});
	/** The display whose "What it shows" panel is open. */
	let blocksFor = $state<Display | null>(null);
	/** Where each display's blocks stand (display id → arrangement); missing follows the family. */
	let displayLayouts = $state<Record<string, TodayLayout>>({});
	/** What is being arranged: the family's Today, or a display's. */
	let arranging = $state<'family' | Display | null>(null);

	/** What the family's Today can show: every card that is on (people differ in what they see). */
	const familyBlocks = $derived(
		availableTodayBlocks({ disabledExtensions: session.disabledExtensions }),
	);
	/** What a display's Today can show: the cards with a glance, nothing only a person has. */
	const displayBlocks = $derived(
		availableTodayBlocks({ familyMode: true, disabledExtensions: session.disabledExtensions }),
	);
	const displaySummary = (id: string) => {
		const own = displayHidden[id];
		if (!own) return t('blocks_display_follows');
		const count = displayBlocks.filter((b) => own.includes(b.id)).length;
		return count === 0 ? t('blocks_display_all') : t('blocks_display_hidden', { count });
	};

	const styleName = (id: StyleId) => t(STYLES[id].nameKey);
	const familyTheme = $derived(appearance.themes.find((th) => th.id === appearance.family));
	/** The family's style: its own choice, else its theme's suggestion, else the default. */
	const familyStyle = $derived<StyleId>(
		appearance.familyStyle ?? familyTheme?.style ?? DEFAULT_STYLE,
	);

	/** A theme tried here, for the family's default; a person's own try has the app's bar. */
	const previewed = $derived(
		appearance.previewingForFamily
			? appearance.themes.find((th) => th.id === appearance.previewing)
			: undefined,
	);
	// Trying the family's theme never outlives the page.
	onDestroy(() => {
		if (appearance.previewingForFamily) appearance.endPreview();
	});

	async function refresh() {
		await appearance.loadThemes();
		const devicesManage = session.can('core.devices.manage');
		const [fetched, chosen, styles, devices, blocks, sizes, layouts] = await Promise.all([
			api.GET('/api/v1/core/themes/fetch'),
			api.GET('/api/v1/core/themes/displays'),
			devicesManage ? api.GET('/api/v1/core/styles/displays') : null,
			devicesManage ? api.GET('/api/v1/core/devices') : null,
			devicesManage ? api.GET('/api/v1/core/today/displays') : null,
			devicesManage ? api.GET('/api/v1/core/displays/text-size') : null,
			devicesManage ? api.GET('/api/v1/core/today/displays/layouts') : null,
		]);
		displayLayouts = layouts?.data ?? {};
		displaySizes = sizes?.data ?? {};
		displayHidden = blocks?.data ?? {};
		fetchState = fetched.data ?? null;
		displayThemes = chosen.data ?? {};
		displayStyles = styles?.data ?? {};
		displays = (devices?.data ?? []).filter((d) => d.kind === 'kiosk');
	}
	$effect(() => {
		if (!session.can('core.settings.manage')) return;
		void refresh();
		const off = onEvent('core.themes.', () => void refresh());
		const offDevices = onEvent('core.device.', () => void refresh());
		return () => {
			off();
			offDevices();
		};
	});

	function run<T>(request: Promise<Answer<T>>, saved?: string) {
		error = null;
		return runAction(request, {
			...(saved && { saved }),
			onError: (failure) => (error = failure.message),
			reload: () => Promise.all([refresh(), appearance.refresh()]),
		});
	}

	const chooseFamily = (theme: string) =>
		run(
			api.POST('/api/v1/actions/core.setFamilyTheme', { body: { theme } }),
			t('appearance_saved'),
		);

	const chooseDisplay = (deviceId: string, theme: string) =>
		run(
			api.POST('/api/v1/actions/core.setDisplayTheme', {
				body: { deviceId, theme: theme === '' ? null : theme },
			}),
			t('appearance_saved'),
		);

	const chooseFamilyStyle = (style: StyleId) =>
		run(
			api.POST('/api/v1/actions/core.setFamilyStyle', { body: { style } }),
			t('appearance_saved'),
		);

	const chooseDisplayStyle = (deviceId: string, style: string) =>
		run(
			api.POST('/api/v1/actions/core.setDisplayStyle', {
				body: { deviceId, style: style === '' ? null : (style as StyleId) },
			}),
			t('appearance_saved'),
		);

	const chooseDisplaySize = (deviceId: string, size: TextSize) =>
		run(
			api.POST('/api/v1/actions/core.setDisplayTextSize', { body: { deviceId, size } }),
			t('appearance_saved'),
		);

	const chooseFamilyBlocks = (hidden: string[] | null) =>
		run(api.POST('/api/v1/actions/core.setFamilyTodayBlocks', { body: { hidden: hidden ?? [] } }));

	const chooseDisplayBlocks = (deviceId: string, hidden: string[] | null) =>
		run(api.POST('/api/v1/actions/core.setDisplayTodayBlocks', { body: { deviceId, hidden } }));

	const chooseFamilyLayout = (layout: TodayLayout | null) =>
		run(api.POST('/api/v1/actions/core.setFamilyTodayLayout', { body: { layout } })).then(() =>
			appearance.refresh(),
		);

	const chooseDisplayLayout = (deviceId: string, layout: TodayLayout | null) =>
		run(
			api.POST('/api/v1/actions/core.setDisplayTodayLayout', { body: { deviceId, layout } }),
		).then(refresh);

	async function install(pack: {
		manifest: Record<string, unknown>;
		tokens: Record<string, unknown>;
		fonts?: Record<string, string>;
	}) {
		busy = true;
		addError = null;
		refused = null;
		try {
			const res = await api.POST('/api/v1/actions/core.installThemePack', { body: { pack } });
			if (res.data?.status === 'applied') {
				const { theme, warnings } = res.data.output;
				toasts.show(t('appearance_installed_ok', { name: theme.name }));
				if (warnings.length > 0) toasts.show(t('appearance_notes', { count: warnings.length }));
				adding = false;
			} else {
				const message = (res.error as { error?: { message?: string } } | undefined)?.error?.message;
				if (message) refused = message;
				else addError = t('error_generic');
			}
			await refresh();
		} catch {
			addError = t('error_generic');
		} finally {
			busy = false;
		}
	}

	async function installFile(event: Event & { currentTarget: HTMLInputElement }) {
		const input = event.currentTarget;
		const file = input.files?.[0];
		input.value = '';
		if (!file) return;
		addError = null;
		try {
			const pack = JSON.parse(await file.text()) as {
				manifest?: Record<string, unknown>;
				tokens?: Record<string, unknown>;
				fonts?: Record<string, string>;
			};
			if (typeof pack !== 'object' || !pack.manifest || !pack.tokens) throw new Error('shape');
			await install({
				manifest: pack.manifest,
				tokens: pack.tokens,
				...(pack.fonts && { fonts: pack.fonts }),
			});
		} catch {
			addError = t('appearance_bad_file');
		}
	}

	async function installUrl(event: SubmitEvent) {
		event.preventDefault();
		urlTried = true;
		if (!isHttpsAddress(url)) {
			void focusFirstInvalid(event.currentTarget);
			return;
		}
		busy = true;
		addError = null;
		refused = null;
		const result = await runAction(
			api.POST('/api/v1/actions/core.installThemePackFromUrl', { body: { url } }),
			{ onError: (failure) => (addError = failure.message), reload: refresh },
		);
		// The pack is fetched by a job: the panel stays open until it says how it went.
		if (result.ok && result.data.status === 'applied') awaited = url;
		else if (result.ok) adding = false;
		busy = false;
	}

	async function remove(theme: Theme) {
		await run(
			api.POST('/api/v1/actions/core.removeThemePack', { body: { id: theme.id } }),
			t('appearance_removed', { name: theme.name }),
		);
	}
</script>

<Page template="settings">
	<PageHeader title={t('nav_theme')} subtitle={t('theme_intro')} />

	<div class="grid gap-7">
		<Section label={t('theme_style_title')} count={t('theme_family_hint')}>
			<p class="text-ink-soft max-w-prose px-1 text-[0.8125rem]">
				{appearance.familyStyle === null && familyTheme?.style
					? t('theme_style_suggested', {
							theme: familyTheme.name,
							style: styleName(familyTheme.style),
						})
					: t('theme_style_hint')}
			</p>
			<ul class="grid gap-3 @3xl:grid-cols-3" aria-label={t('theme_style_title')}>
				{#each STYLE_IDS as id (id)}
					<StyleTile {id} inUse={familyStyle === id}>
						{#snippet actions()}
							{#if familyStyle !== id}
								<Button
									type="button"
									variant="secondary"
									class="grow"
									data-testid="family-style-{id}"
									onclick={() => chooseFamilyStyle(id)}>{t('appearance_make_family')}</Button
								>
							{/if}
						{/snippet}
					</StyleTile>
				{/each}
			</ul>
		</Section>

		<Section label={t('theme_family_title')} count={t('theme_family_hint')}>
			{#snippet actions()}
				<Button
					type="button"
					variant="ghost"
					size="sm"
					onclick={() => ((adding = true), (addError = null), (refused = null))}
					><Plus class="size-4" aria-hidden="true" />{t('appearance_install_title')}</Button
				>
			{/snippet}
			<ul class="grid gap-3 @sm:grid-cols-2 @2xl:grid-cols-3">
				{#each appearance.themes as theme (theme.id)}
					{@const isFamily = appearance.family === theme.id}
					{@const trying = appearance.previewing === theme.id}
					<ThemeTile {theme} familyDefault={isFamily} inUse={isFamily} {trying}>
						{#snippet actions()}
							{#if !isFamily}
								<Button
									type="button"
									variant="secondary"
									class="grow"
									data-testid="family-{theme.id}"
									onclick={() => chooseFamily(theme.id)}>{t('appearance_make_family')}</Button
								>
							{/if}
							{#if !trying && appearance.current !== theme.id}
								<Button
									type="button"
									size="sm"
									variant="ghost"
									class="grow"
									data-testid="preview-{theme.id}"
									onclick={() => appearance.preview(theme.id, { forFamily: true })}
									>{t('appearance_preview')}</Button
								>
							{/if}
							{#if theme.source === 'installed'}
								<ConfirmButton
									label={t('appearance_remove')}
									confirmLabel={t('appearance_remove_confirm', { name: theme.name })}
									onconfirm={() => remove(theme)}
								/>
							{/if}
						{/snippet}
					</ThemeTile>
				{/each}
			</ul>
		</Section>

		<Section label={t('blocks_title')} count={t('theme_family_hint')}>
			<p class="text-ink-soft max-w-prose px-1 text-[0.8125rem]">{t('blocks_family_hint')}</p>
			<TodayBlocksList
				id="family-blocks"
				blocks={familyBlocks}
				hidden={appearance.familyHidden}
				onchange={chooseFamilyBlocks}
			/>
			<div>
				<Button
					type="button"
					variant="secondary"
					data-testid="arrange-family"
					onclick={() => (arranging = 'family')}>{t('edit_places')}</Button
				>
			</div>
		</Section>

		{#if displays.length > 0}
			<Section label={t('theme_displays_title')} count={displays.length}>
				<Card rows>
					{#each displays as display (display.id)}
						<SettingRow
							label={display.name}
							for="display-style-{display.id}"
							hint={t('devices_display_theme_hint')}
						>
							{#snippet control()}
								<div class="grid gap-2">
									<span aria-hidden="true" class="text-ink-soft -mb-1 text-xs font-semibold"
										>{t('theme_style_label')}</span
									>
									<SelectField
										id="display-style-{display.id}"
										aria-label={t('theme_display_style', { name: display.name })}
										value={displayStyles[display.id] ?? ''}
										onchange={(e) => chooseDisplayStyle(display.id, e.currentTarget.value)}
									>
										<option value=""
											>{t('theme_display_style_default', { name: styleName(familyStyle) })}</option
										>
										{#each STYLE_IDS as id (id)}
											<option value={id}>{styleName(id)}</option>
										{/each}
									</SelectField>
									<span aria-hidden="true" class="text-ink-soft -mb-1 text-xs font-semibold"
										>{t('devices_display_theme')}</span
									>
									<SelectField
										id="display-theme-{display.id}"
										aria-label={t('theme_display_theme', { name: display.name })}
										value={displayThemes[display.id] ?? ''}
										onchange={(e) => chooseDisplay(display.id, e.currentTarget.value)}
									>
										<option value=""
											>{t('theme_display_theme_default', { name: familyTheme?.name ?? '' })}</option
										>
										{#each appearance.themes as theme (theme.id)}
											<option value={theme.id}>{theme.name}</option>
										{/each}
									</SelectField>
									<span aria-hidden="true" class="text-ink-soft -mb-1 text-xs font-semibold"
										>{t('theme_display_text_size_label')}</span
									>
									<SelectField
										id="display-text-size-{display.id}"
										aria-label={t('theme_display_text_size', { name: display.name })}
										value={displaySizes[display.id] ?? 'normal'}
										onchange={(e) =>
											chooseDisplaySize(display.id, e.currentTarget.value as TextSize)}
									>
										{#each TEXT_SIZES as size (size)}
											<option value={size}>{t(`appearance_text_size_${size}`)}</option>
										{/each}
									</SelectField>
									<span aria-hidden="true" class="text-ink-soft -mb-1 text-xs font-semibold"
										>{t('blocks_title')}</span
									>
									<Button
										type="button"
										variant="secondary"
										class="justify-between"
										data-testid="display-blocks-{display.id}"
										aria-label={t('blocks_display_title', { name: display.name })}
										onclick={() => (blocksFor = display)}>{displaySummary(display.id)}</Button
									>
									<Button
										type="button"
										variant="secondary"
										data-testid="arrange-{display.id}"
										aria-label={t('edit_places_display', { name: display.name })}
										onclick={() => (arranging = display)}>{t('edit_places')}</Button
									>
								</div>
							{/snippet}
						</SettingRow>
					{/each}
				</Card>
			</Section>
		{/if}

		{#if error}<p class="text-attention font-semibold" role="alert">{error}</p>{/if}
		{#if previewed}
			<div
				class="bg-surface shadow-pop sticky bottom-24 z-30 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[var(--r-card)] border px-4 py-3 md:bottom-6"
				role="status"
				data-testid="theme-preview-bar"
			>
				<div class="grid min-w-0 flex-1 gap-0.5">
					<span class="font-bold">{t('appearance_previewing', { name: previewed.name })}</span>
					<small class="text-ink-soft text-xs">{t('appearance_preview_hint')}</small>
				</div>
				<div class="flex flex-wrap gap-2">
					<Button type="button" size="sm" onclick={() => chooseFamily(previewed.id)}
						>{t('appearance_make_family')}</Button
					>
					<Button type="button" size="sm" variant="ghost" onclick={() => appearance.endPreview()}
						>{t('appearance_preview_end')}</Button
					>
				</div>
			</div>
		{/if}
	</div>

	<SidePanel
		open={blocksFor !== null}
		title={blocksFor ? t('blocks_display_title', { name: blocksFor.name }) : ''}
		closeLabel={t('side_panel_close')}
		onclose={() => (blocksFor = null)}
	>
		{#if blocksFor}
			{@const display = blocksFor}
			<div class="grid gap-3">
				<p class="text-ink-soft text-[0.8125rem]">{t('blocks_display_hint')}</p>
				<TodayBlocksList
					id="display-blocks"
					blocks={displayBlocks}
					hidden={displayHidden[display.id] ?? appearance.familyHidden}
					onchange={(hidden) => chooseDisplayBlocks(display.id, hidden)}
					follow={{
						own: displayHidden[display.id] !== undefined,
						followLabel: t('blocks_follow'),
						ownLabel: t('blocks_display_own'),
					}}
				/>
			</div>
		{/if}
	</SidePanel>

	<SidePanel
		open={arranging !== null}
		title={arranging === null
			? ''
			: arranging === 'family'
				? t('edit_places_family')
				: t('edit_places_display', { name: arranging.name })}
		closeLabel={t('side_panel_close')}
		onclose={() => (arranging = null)}
	>
		{#if arranging === 'family'}
			<div class="grid gap-3">
				<p class="text-ink-soft text-[0.8125rem]">
					{t('edit_places_family_hint', { style: styleName('broadsheet') })}
				</p>
				<TodayArrangeColumns
					source={unitSource({ disabledExtensions: session.disabledExtensions })}
					blocks={familyBlocks}
					hidden={appearance.familyHidden}
					layout={appearance.familyLayout}
					onchange={chooseFamilyLayout}
					resetLabel={appearance.familyLayout ? t('edit_places_reset') : undefined}
				/>
			</div>
		{:else if arranging}
			{@const display = arranging}
			<div class="grid gap-3">
				<p class="text-ink-soft text-[0.8125rem]">
					{t('edit_places_display_hint', { style: styleName('broadsheet') })}
				</p>
				<TodayArrangeColumns
					source={unitSource({
						familyMode: true,
						disabledExtensions: session.disabledExtensions,
					})}
					blocks={displayBlocks}
					hidden={displayHidden[display.id] ?? appearance.familyHidden}
					layout={displayLayouts[display.id] ?? appearance.familyLayout}
					onchange={(layout) => chooseDisplayLayout(display.id, layout)}
					resetLabel={displayLayouts[display.id] ? t('edit_reset') : undefined}
				/>
			</div>
		{/if}
	</SidePanel>

	<SidePanel
		open={adding}
		title={t('appearance_install_title')}
		closeLabel={t('side_panel_close')}
		onclose={() => (adding = false)}
	>
		<div class="grid gap-6">
			<div class="grid gap-2">
				<Label for="theme-file">{t('appearance_install_file')}</Label>
				<input
					id="theme-file"
					type="file"
					accept=".json,application/json"
					disabled={busy}
					onchange={installFile}
					class="file:bg-idle file:text-ink text-ink-soft text-sm file:mr-3 file:min-h-10 file:cursor-pointer file:rounded-[var(--r-ctl)] file:border-0 file:px-3 file:font-semibold"
				/>
				<p class="text-ink-soft text-[0.8125rem]">{t('appearance_install_file_hint')}</p>
			</div>
			<form class="grid gap-2" onsubmit={installUrl}>
				<Label for="theme-url">{t('appearance_install_url')}</Label>
				<Input
					id="theme-url"
					type="url"
					bind:value={url}
					placeholder="https://"
					autocomplete="off"
					spellcheck={false}
					required
					{...fieldAria(urlError, 'theme-url')}
				/>
				<FieldError for="theme-url" error={urlError} />
				<p class="text-ink-soft text-[0.8125rem]">{t('appearance_install_url_hint')}</p>
				{#if fetchState?.status === 'fetching'}
					<p class="text-ink-soft text-sm" role="status">{t('appearance_fetching')}</p>
				{:else if fetchState?.status === 'failed' && fetchState.url === url}
					{#if fetchState.problem?.code === 'refused' && fetchState.problem.detail}
						<PackRefusal message="appearance_install_failed" detail={fetchState.problem.detail} />
					{:else}
						<p class="text-attention text-sm font-semibold" role="alert">
							{fetchProblem(fetchState)}
						</p>
					{/if}
				{/if}
				<div>
					<Button type="submit" variant="primary" disabled={busy || awaited !== null}
						>{t('appearance_install_button')}</Button
					>
				</div>
			</form>
			{#if refused}<PackRefusal message="appearance_install_failed" detail={refused} />{/if}
			{#if addError}<p class="text-attention text-sm font-semibold" role="alert">{addError}</p>{/if}
		</div>
	</SidePanel>
</Page>
