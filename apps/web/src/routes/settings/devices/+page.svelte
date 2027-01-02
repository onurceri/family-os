<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';

	import { Button } from '@famos/ui/button';
	import { Input } from '@famos/ui/input';
	import { Label } from '@famos/ui/label';
	import {
		Card,
		ConfirmButton,
		EmptyState,
		IconButton,
		Page,
		PageHeader,
		Pill,
		Row,
		Section,
		SidePanel,
		SwitchRow,
		wide,
	} from '@famos/ui/famos';
	import { ChevronRight, Monitor, Plus, Smartphone, Tablet } from '@lucide/svelte';
	import { api } from '#lib/api.js';
	import { runAction } from '#lib/run-action.js';
	import Slot from '@famos/ui/slot';
	import { contributions } from '#lib/extensions.js';
	import { dateTimeFormat } from '#lib/format.svelte.js';
	import { t, tDynamic } from '#lib/i18n.svelte.js';
	import { onEvent } from '#lib/realtime.js';
	import { session } from '#lib/session.svelte.js';
	import { familyModeCapabilities } from '#lib/today/today-data.svelte.js';
	import AddDevice, { type AddStart } from './AddDevice.svelte';
	import SleepField from './SleepField.svelte';
	import {
		DEFAULT_FROM,
		DEFAULT_UNTIL,
		sleepChanged,
		sleepChoiceOf,
		sleepProblem,
		sleepToSave,
	} from './sleep-field.js';
	import DisplayForm from './DisplayForm.svelte';
	import { displayOptions, leftOutNames } from './display-options.js';
	import DisplayPages from './DisplayPages.svelte';
	import {
		DEFAULT_DURATIONS,
		listedPages,
		type PagesChoice,
		pagesChanged,
		rotationToSave,
	} from './display-pages.js';

	/**
	 * Devices: this device in one sentence and one button; one list of the
	 * family's devices (family tablets and phones, and screens), each opening its panel; "Add a
	 * device" asks what is being added and walks through numbered steps. A display's pairing link
	 * (`?code=`) opens that sheet at the screen's steps with the code filled. Photos and the weather
	 * have their own page.
	 */
	type Device = {
		id: string;
		name: string;
		kind: 'family' | 'kiosk';
		createdAt: number;
		lastSeenAt: number;
		display: { capabilities: string[]; showNames: boolean; leftOut: string[] } | null;
	};
	type Option = { id: string; label: string };
	type Rotation = Omit<PagesChoice, 'pages'> & { pages: string[] };

	let devices = $state<Device[]>([]);
	let current = $state<{ id: string; name: string } | null>(null);
	/** The pages each screen shows between Today's turns (screen id → pages and durations). */
	let rotations = $state<Record<string, Rotation>>({});
	/** The family devices that show no photos when nobody is using them (on for all others). */
	let slideshowOff = $state<string[]>([]);
	let slideshowError = $state<string | null>(null);
	/** The hours each device goes dark (device id → hours); a device not in it never does. */
	let sleeps = $state<Record<string, { from: string; until: string }>>({});
	let loaded = $state(false);
	let error = $state<string | null>(null);

	let allOptions = $state<Option[]>([]);
	/** Until the options are in, pairing would send no capabilities at all. */
	let optionsLoaded = $state(false);
	// Only what a display can show: a capability is offered when the display's Today (family
	// mode), a display widget, a status pill or ambient mode needs it (`requires`).
	const { offered: shown, optIn } = displayOptions(familyModeCapabilities(), contributions.slots);
	const options = $derived(allOptions.filter((o) => shown.has(o.id)));

	// Adding a device. A display's pairing link (`?code=`) opens the sheet at the screen's steps.
	let adding = $state(false);
	let start = $state<AddStart>(null);
	const linkCode = $derived(page.url.searchParams.get('code'));
	$effect(() => {
		if (linkCode === null) return;
		start = { kind: 'screen', code: linkCode };
		adding = true;
	});

	function openAdd(from: AddStart = null) {
		start = from;
		adding = true;
	}

	function closeAdd() {
		adding = false;
		if (linkCode !== null) void goto('/settings/devices', { replace: true });
	}

	// The device panels: a screen is edited; a family device is read, its photos switched, and
	// removed.
	let openId = $state<string | null>(null);
	let editName = $state('');
	let editCaps = $state<string[]>([]);
	let editNames = $state(false);
	let editPages = $state<string[]>([]);
	let editTodaySeconds = $state<number>(DEFAULT_DURATIONS.todaySeconds);
	let editPageSeconds = $state<number>(DEFAULT_DURATIONS.pageSeconds);
	let editBackSeconds = $state<number>(DEFAULT_DURATIONS.backSeconds);
	let editSleepOn = $state(false);
	let editSleepFrom = $state(DEFAULT_FROM);
	let editSleepUntil = $state(DEFAULT_UNTIL);
	let sleepError = $state<string | null>(null);
	let editError = $state<string | null>(null);
	let renameError = $state<string | null>(null);
	let editForm = $state<HTMLFormElement>();

	const opened = $derived(devices.find((d) => d.id === openId));
	const thisTrusted = $derived(current !== null);
	/** The pages a screen has as the panel lists them: the ones that still exist and are allowed. */
	const savedPages = (device: Device): PagesChoice => {
		const rotation = rotations[device.id];
		const pages = listedPages(
			contributions.slots,
			device.display?.capabilities ?? [],
			rotation?.pages ?? [],
			session.disabledExtensions,
		).map((c) => c.id);
		return { ...DEFAULT_DURATIONS, ...rotation, pages };
	};
	const editChoice = $derived<PagesChoice>({
		pages: editPages,
		todaySeconds: editTodaySeconds,
		pageSeconds: editPageSeconds,
		backSeconds: editBackSeconds,
	});
	const renamed = $derived(
		opened?.kind === 'family' && editName.trim() !== '' && editName.trim() !== opened.name,
	);
	const editDirty = $derived(
		renamed ||
			(opened?.kind === 'kiosk' &&
				(editName !== opened.name ||
					editNames !== (opened.display?.showNames ?? false) ||
					[...editCaps].sort().join() !== [...(opened.display?.capabilities ?? [])].sort().join() ||
					pagesChanged(editChoice, savedPages(opened)) ||
					sleepChanged(
						{ on: editSleepOn, from: editSleepFrom, until: editSleepUntil },
						sleeps[opened.id],
					))),
	);

	const when = (ms: number) =>
		dateTimeFormat({ dateStyle: 'medium', timeStyle: 'short' }).format(ms);
	/** The day only, so a row's meta fits a phone. */
	const day = (ms: number) => dateTimeFormat({ dateStyle: 'medium' }).format(ms);
	const kindLabel = (d: Device) =>
		d.kind === 'kiosk' ? t('devices_kind_screen') : t('devices_trusted_badge');

	/** What a display said its screen had no room for, in words; null when everything fits. */
	const leftOutLine = (d: Device | undefined): string | null => {
		const parts = leftOutNames(d?.display?.leftOut ?? [], contributions.slots).map((name) =>
			'key' in name ? t(name.key) : name.labelKey ? tDynamic(name.labelKey) : name.id,
		);
		if (parts.length === 0) return null;
		const list =
			parts.length === 1
				? (parts[0] as string)
				: t('today_names_and', { list: parts.slice(0, -1).join(', '), last: parts.at(-1) });
		return t('devices_left_out', { parts: list });
	};

	async function load() {
		const [list, mine, pages, slideshow, sleep] = await Promise.all([
			api.GET('/api/v1/core/devices'),
			api.GET('/api/v1/core/devices/current'),
			api.GET('/api/v1/core/displays/pages'),
			api.GET('/api/v1/core/devices/slideshow'),
			api.GET('/api/v1/core/devices/sleep'),
		]);
		devices = list.data ?? [];
		rotations = pages.data?.displays ?? {};
		slideshowOff = slideshow.data?.off ?? [];
		sleeps = Object.fromEntries(
			(sleep.data?.devices ?? []).map((d) => [d.deviceId, { from: d.from, until: d.until }]),
		);
		current = mine.data?.device ?? null;
		if (!optionsLoaded) {
			const caps = await api.GET('/api/v1/core/displays/capabilities');
			allOptions = (caps.data ?? []).map((c) => ({ id: c.id, label: tDynamic(c.label) }));
			optionsLoaded = true;
		}
		loaded = true;
	}

	$effect(() => {
		if (!session.can('core.devices.manage')) return;
		void load();
		const offDevice = onEvent('core.device.', () => void load());
		const offFit = onEvent('core.displayFit.', () => void load());
		return () => {
			offDevice();
			offFit();
		};
	});

	function openDevice(device: Device) {
		openId = device.id;
		slideshowError = null;
		sleepError = null;
		const sleep = sleepChoiceOf(sleeps[device.id]);
		editSleepOn = sleep.on;
		editSleepFrom = sleep.from;
		editSleepUntil = sleep.until;
		editName = device.name;
		editCaps = [...(device.display?.capabilities ?? [])];
		editNames = device.display?.showNames ?? false;
		const pages = savedPages(device);
		editPages = pages.pages;
		editTodaySeconds = pages.todaySeconds;
		editPageSeconds = pages.pageSeconds;
		editBackSeconds = pages.backSeconds;
		editError = null;
		renameError = null;
	}

	async function saveDisplay() {
		if (!openId) return;
		editError = null;
		const deviceId = openId;
		const screen = await runAction(
			api.POST('/api/v1/actions/core.updateDisplay', {
				body: { deviceId, name: editName, capabilities: editCaps, showNames: editNames },
			}),
			{ onError: (failure) => (editError = failure.message) },
		);
		if (!screen.ok) return;
		const hours = await runAction(
			api.POST('/api/v1/actions/core.setDeviceSleep', {
				body: {
					deviceId,
					sleep: sleepToSave({ on: editSleepOn, from: editSleepFrom, until: editSleepUntil }),
				},
			}),
			{ onError: (failure) => (editError = failure.message) },
		);
		if (!hours.ok) {
			await load();
			return;
		}
		// The screen is saved; the pages are the second half of the same Save.
		const rotation = rotationToSave(editChoice);
		const pages = await runAction(
			api.POST('/api/v1/actions/core.setDisplayPages', { body: { deviceId, rotation } }),
			{ onError: () => (editError = t('devices_pages_error')) },
		);
		if (!pages.ok) {
			await load();
			return;
		}
		openId = null;
		await load();
	}

	/** A family device's name, the one thing of it that is typed: saved by its own button. */
	async function rename(deviceId: string) {
		renameError = null;
		const result = await runAction(
			api.POST('/api/v1/actions/core.renameDevice', { body: { deviceId, name: editName } }),
			{ onError: (failure) => (renameError = failure.message) },
		);
		if (!result.ok) return;
		await load();
		editName = devices.find((d) => d.id === deviceId)?.name ?? editName;
		if (deviceId === current?.id) current = { id: deviceId, name: editName };
	}

	async function setSlideshow(deviceId: string, on: boolean) {
		slideshowError = null;
		const result = await runAction(
			api.POST('/api/v1/actions/core.setDeviceSlideshow', { body: { deviceId, on } }),
			{ onError: (failure) => (slideshowError = failure.message) },
		);
		await load();
		// Changed on this very device: it follows at once.
		if (result.ok && deviceId === current?.id) await session.refresh();
	}

	/** A family device's hours apply at once, as its photo switch does. */
	async function saveSleep(deviceId: string) {
		const choice = { on: editSleepOn, from: editSleepFrom, until: editSleepUntil };
		if (sleepProblem(choice) || (choice.on && sleepToSave(choice) === null)) return;
		sleepError = null;
		const result = await runAction(
			api.POST('/api/v1/actions/core.setDeviceSleep', {
				body: { deviceId, sleep: sleepToSave(choice) },
			}),
			{ onError: (failure) => (sleepError = failure.message) },
		);
		await load();
		if (result.ok && deviceId === current?.id) await session.refresh();
	}

	async function forget() {
		error = null;
		await runAction(api.POST('/api/v1/core/devices/forget'), {
			onError: (failure) => (error = failure.message),
			reload: load,
		});
	}

	async function remove(id: string) {
		error = null;
		const result = await runAction(
			api.POST('/api/v1/actions/core.revokeDevice', { body: { deviceId: id } }),
			{ onError: (failure) => (error = failure.message) },
		);
		if (!result.ok) return;
		openId = null;
		await load();
	}

	const discard = $derived({
		title: t('discard_title'),
		description: t('discard_hint'),
		keep: t('discard_keep'),
		discard: t('discard_confirm'),
	});
</script>

{#snippet removeButton()}
	{#if opened}
		<ConfirmButton
			label={t('devices_revoke')}
			confirmLabel={t('devices_revoke_confirm')}
			onconfirm={() => remove(opened.id)}
		/>
	{/if}
{/snippet}

<Page template="settings">
	<PageHeader title={t('nav_devices_displays')}>
		{#snippet actions()}
			{#if wide.current}
				<Button variant="primary" onclick={() => openAdd()}
					><Plus aria-hidden="true" />{t('devices_add')}</Button
				>
			{:else}
				<IconButton variant="primary" label={t('devices_add')} onclick={() => openAdd()}>
					<Plus class="size-5" aria-hidden="true" />
				</IconButton>
			{/if}
		{/snippet}
	</PageHeader>

	<div class="grid gap-7">
		<Section label={t('devices_this')}>
			<Card rows data-testid="this-device">
				<Row
					wrap={!current}
					title={current ? current.name : t('devices_this_untrusted')}
					meta={current ? t('devices_trusted_badge') : t('devices_trust_hint')}
				>
					{#snippet lead()}<Tablet class="size-5" aria-hidden="true" />{/snippet}
					{#snippet trail()}
						{#if current}
							<ConfirmButton
								label={t('devices_forget_short')}
								confirmLabel={t('devices_forget_confirm')}
								onconfirm={forget}
							/>
						{:else}
							<Button size="sm" variant="secondary" onclick={() => openAdd({ kind: 'shared' })}
								>{t('devices_trust')}</Button
							>
						{/if}
					{/snippet}
				</Row>
			</Card>
		</Section>

		{#if devices.length > 0}
			<Section label={t('devices_list')} count={devices.length}>
				<Card rows data-testid="device-list">
					{#each devices as device (device.id)}
						<Row
							title={device.id === current?.id
								? `${device.name} · ${t('devices_this_short')}`
								: device.name}
							meta={t('devices_last_used', { when: day(device.lastSeenAt) })}
							onclick={() => openDevice(device)}
							aria-label={device.name}
							data-testid="device-row"
						>
							{#snippet lead()}
								{#if device.kind === 'kiosk'}<Monitor class="size-5" aria-hidden="true" />
								{:else}<Smartphone class="size-5" aria-hidden="true" />{/if}
							{/snippet}
							{#snippet trail()}
								<Pill>{kindLabel(device)}</Pill>
								<ChevronRight class="text-ink-soft size-4" aria-hidden="true" />
							{/snippet}
						</Row>
					{/each}
				</Card>
			</Section>
		{:else if loaded}
			<EmptyState art="devices" title={t('devices_none')} hint={t('devices_none_hint')}
			></EmptyState>
		{/if}
		{#if error}<p class="text-attention text-sm font-semibold" role="alert">{error}</p>{/if}

		<!-- Where else the family chooses what displays show (photos and the weather). -->
		<Slot name="settings.display" />
	</div>

	<AddDevice
		open={adding}
		{start}
		{options}
		{optIn}
		{optionsLoaded}
		{thisTrusted}
		onclose={closeAdd}
		onchanged={() => void load()}
	/>

	<!-- A screen is edited (Save, Cancel, Remove); a family device is read, its photos switched
	     (at once), and removed. -->
	<SidePanel
		open={opened !== undefined}
		title={opened?.name ?? ''}
		closeLabel={t('side_panel_close')}
		cancelLabel={opened?.kind === 'kiosk' ? t('cancel') : undefined}
		saveLabel={t('save')}
		onsave={opened?.kind === 'kiosk' ? () => editForm?.requestSubmit() : undefined}
		danger={opened?.kind === 'kiosk' ? removeButton : undefined}
		footer={opened?.kind === 'family' ? removeButton : undefined}
		onclose={() => (openId = null)}
		dirty={editDirty}
		{discard}
	>
		{#if opened?.kind === 'kiosk'}
			{@const leftOut = leftOutLine(opened)}
			{#if leftOut}
				<p class="text-ink-soft mb-4 text-sm" data-testid="display-left-out">{leftOut}</p>
			{/if}
			<DisplayForm
				idPrefix="edit"
				options={allOptions.filter((o) => shown.has(o.id) || editCaps.includes(o.id))}
				bind:form={editForm}
				bind:name={editName}
				bind:capabilities={editCaps}
				bind:showNames={editNames}
				bind:sleepOn={editSleepOn}
				bind:sleepFrom={editSleepFrom}
				bind:sleepUntil={editSleepUntil}
				error={editError}
				onsubmit={saveDisplay}
			/>
			<div class="mt-5">
				<DisplayPages
					idPrefix="edit"
					ticked={editCaps}
					bind:pages={editPages}
					bind:todaySeconds={editTodaySeconds}
					bind:pageSeconds={editPageSeconds}
					bind:backSeconds={editBackSeconds}
				/>
			</div>
		{:else if opened}
			<div class="grid gap-4">
				<form
					class="grid gap-1.5"
					onsubmit={(event) => {
						event.preventDefault();
						if (renamed) void rename(opened.id);
					}}
				>
					<Label for="family-name">{t('devices_name')}</Label>
					<div class="flex gap-2">
						<Input id="family-name" class="min-w-0 flex-1" bind:value={editName} maxlength={60} />
						<Button type="submit" variant="secondary" disabled={!renamed}>{t('save')}</Button>
					</div>
					{#if renameError}
						<p class="text-attention text-sm font-semibold" role="alert">{renameError}</p>
					{/if}
				</form>
				<SleepField
					idPrefix="family"
					bind:on={editSleepOn}
					bind:from={editSleepFrom}
					bind:until={editSleepUntil}
					onchange={(on) => {
						editSleepOn = on;
						void saveSleep(opened.id);
					}}
					ontimes={() => void saveSleep(opened.id)}
				/>
				{#if sleepError}
					<p class="text-attention text-sm font-semibold" role="alert">{sleepError}</p>
				{/if}
				<Card rows>
					{#key `${opened.id}:${slideshowOff.includes(opened.id)}`}
						<SwitchRow
							id="device-slideshow"
							label={t('devices_slideshow')}
							hint={t('devices_slideshow_hint')}
							checked={!slideshowOff.includes(opened.id)}
							onchange={(on) => void setSlideshow(opened.id, on)}
						/>
					{/key}
				</Card>
				{#if slideshowError}
					<p class="text-attention mt-2 text-sm font-semibold" role="alert">{slideshowError}</p>
				{/if}
				<!-- Why it would show nothing (an extension's note, when it has one). -->
				<Slot name="device.slideshowNote" />
			</div>
			<div class="mt-5 grid gap-3 text-sm">
				<p>{t('devices_family_about')}</p>
				<p class="text-ink-soft">
					{t('devices_added', { when: when(opened.createdAt) })}<br />
					{t('devices_last_used', { when: when(opened.lastSeenAt) })}
				</p>
			</div>
		{/if}
	</SidePanel>
</Page>
