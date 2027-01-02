<script lang="ts">
	import { dateLocale, formatTime } from '@famos/time';
	import { untrack } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { provideAppContext } from '@famos/ui/app';
	import { trackWork } from '@famos/ui/famos';
	import type { DisplayScreen, SlotContribution } from '@famos/ui/slots';
	import { api } from '#lib/api.js';
	import SleepCover from '#lib/SleepCover.svelte';
	import { appearance } from '#lib/appearance.svelte.js';
	import { browserFormatLocale } from '#lib/family.svelte.js';
	import { memberPhotoUrl } from '#lib/member-photo.js';
	import { contributions, enabledOnly } from '#lib/extensions.js';
	import {
		bootLanguage,
		getLocale,
		loadLanguages,
		setLocale,
		t,
		tDynamic,
	} from '#lib/i18n.svelte.js';
	import { connectRealtime, onEvent, onSessionDoubt } from '#lib/realtime.js';
	import { onExtensionsChanged } from '#lib/server-changes.js';
	import { keepLastClock, readLastClock } from '#lib/display/last-clock.js';
	import {
		goTo,
		type RotationConfig,
		type RotationState,
		startRotation,
		step,
		tick,
		touch,
	} from '#lib/display/rotation.js';
	import { familyModeCapabilities } from '#lib/today/today-data.svelte.js';
	import { TEXT_SCALE, type TextSize } from '#lib/text-size.js';
	import type { TodayLayout } from '#lib/today/layout.js';
	import FamilyToday from './FamilyToday.svelte';
	import PairScreen from './PairScreen.svelte';
	import UnreachableClock from './UnreachableClock.svelte';

	/**
	 * The family display. Nobody signs in here: an unpaired browser asks for
	 * a pairing code; a paired one shows Today in family mode, in the display's style: no person,
	 * nothing to act on, only what an admin allowed at pairing. The display's status pills sit in
	 * the head, the `display.widget` tiles in a band at the foot, and ambient mode covers it all
	 * after a while idle. A display that was given pages shows them in turn between Today's turns
	 * (`rotation.ts`), with dots at the foot; a touch holds the screen. It depends on nothing a signed-in member has (`/core/me`, family
	 * settings).
	 */
	type Me = {
		name: string;
		familyName: string | null;
		capabilities: string[];
		showNames: boolean;
		timeZone: string;
		locale: string;
		formatLocale: string;
		weekStart: number;
		hourCycle: 'h12' | 'h23';
		temperatureUnit: 'celsius' | 'fahrenheit';
		disabledExtensions: string[];
		theme: string | null;
		/** The blocks this display's Today hides. */
		hidden: string[];
		/** Where its blocks stand; null is the style's own arrangement. */
		layout: TodayLayout | null;
		/** The pages this display shows between Today's turns; null shows only Today. */
		rotation: (RotationConfig & { pages: string[] }) | null;
		/** This display's text size, chosen in Settings (Theme, Displays). */
		textSize: TextSize;
		/** The hours this screen goes dark, in the family's time zone; null never sleeps. */
		sleep: { from: string; until: string } | null;
	};
	type Member = { id: string; displayName: string; color: string; photoUrl: string | null };

	/** `signedIn`: the family uses this browser (a member's session, or a trusted family device). */
	let phase = $state<'loading' | 'unpaired' | 'paired' | 'signedIn'>('loading');
	let me = $state<Me | null>(null);
	let members = $state<Member[]>([]);
	/** The members are in (or not shown): only then does Today start, so it reads once. */
	let membersLoaded = $state(false);
	let unreachable = $state(false);
	let now = $state(new Date());
	/** Bumped every few minutes: Today reads again and the widgets reload from scratch. */
	let refreshKey = $state(0);
	/** Bumped to remount the pairing screen: a consumed code is useless, a fresh one is needed. */
	let pairKey = $state(0);
	/** The pairing screen reported "paired" and the first `check()` after it has not finished. */
	let justPaired = false;

	/** Dates and times on the display: its language's words, the family's region and clock. */
	const shownDateLocale = () =>
		dateLocale(getLocale(), me?.formatLocale ?? browserFormatLocale(), me?.hourCycle ?? 'h23');

	// What widgets (written for the app) may use; the display has no member, no toasts, no drafts.
	provideAppContext({
		t: (key, options) => tDynamic(key, options),
		locale: () => getLocale(),
		formatLocale: () => me?.formatLocale ?? browserFormatLocale(),
		dateLocale: shownDateLocale,
		weekStart: () => me?.weekStart ?? 1,
		hourCycle: () => me?.hourCycle ?? 'h23',
		temperatureUnit: () => me?.temperatureUnit ?? 'celsius',
		members: () => members,
		me: () => null,
		fullSignIn: () => false,
		can: (capability) => me?.capabilities.includes(capability) ?? false,
		// A display only looks: it never changes or suggests anything.
		access: () => 'no',
		accessFor: () => 'no',
		approval: () => undefined,
		familyAddress: () => location.origin,
		timeZone: () => me?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
		onEvent,
		draftPresenter: () => undefined,
		slots: () => [],
		isAppPath: () => false,
		share: () => undefined,
		addPlaces: () => [],
		toast: () => {},
		failureText: (_error, fallback) => fallback,
		sentForApproval: () => {},
		awaitsApproval: () => false,
		awaitedChange: () => undefined,
		awaitedNew: () => [],
		roleManagers: () => undefined,
		// A display only looks: no actions, no offline queue.
		runAction: () => Promise.reject(new Error('Displays cannot run actions')),
		waiting: () => [],
		offline: () => false,
		query: () => new URLSearchParams(),
		setQuery: () => {},
	});

	async function check() {
		try {
			const res = await api.GET('/api/v1/core/displays/me');
			if (res.data) {
				const first = me === null;
				me = res.data;
				phase = 'paired';
				unreachable = false;
				justPaired = false;
				keepLastClock(res.data);
				if (first || getLocale() !== res.data.locale) {
					// The display speaks the family's language (never a member's).
					await loadLanguages();
					await setLocale(res.data.locale);
				}
				// The display's own theme and style, else the family's; it keeps
				// following the sun.
				appearance.applyStyle(res.data.style);
				void appearance.apply(res.data.theme);
				await loadMembers();
			} else if (res.response.status === 409) {
				me = null;
				members = [];
				membersLoaded = false;
				phase = 'signedIn';
				unreachable = false;
			} else if (res.response.status === 401) {
				// Never paired, or revoked: back to the pairing screen.
				me = null;
				members = [];
				membersLoaded = false;
				phase = 'unpaired';
				unreachable = false;
				// The screen that just paired has stopped polling and holds a used-up code.
				if (justPaired) restartPairing();
			} else {
				unreachable = true;
				if (justPaired) restartPairing();
			}
		} catch {
			unreachable = true;
			if (justPaired) restartPairing();
		}
	}

	function restartPairing() {
		justPaired = false;
		phase = 'unpaired';
		pairKey++;
	}

	async function loadMembers() {
		if (!me?.showNames) {
			members = [];
			membersLoaded = true;
			return;
		}
		const res = await api.GET('/api/v1/core/members');
		const next = (res.data ?? []).map((m) => ({
			id: m.id,
			displayName: m.displayName,
			color: m.color,
			photoUrl: memberPhotoUrl(m.id, m.photo),
		}));
		// The same members keep the same array, so nothing that reads them runs again.
		if (JSON.stringify(next) !== JSON.stringify(members)) members = next;
		membersLoaded = true;
	}

	$effect(() => {
		void check();
	});

	// A screen with no family yet speaks the browser's language; paired, it takes the family's. One
	// that knew its family before it started keeps the family's while it waits for the server.
	$effect(() => {
		if (phase === 'paired') return;
		const last = phase === 'loading' ? readLastClock() : null;
		untrack(() => void (last ? setLocale(last.locale) : bootLanguage(() => phase !== 'paired')));
	});

	// A screen that starts before the server does asks until it answers. No answer yet counts as
	// unreachable too: on a network that swallows the request it would say "Loading" for minutes.
	$effect(() => {
		if (phase !== 'loading') return;
		const again = setInterval(() => {
			unreachable = true;
			void check();
		}, 5_000);
		return () => clearInterval(again);
	});

	// Signing out or forgetting the device in another tab turns this into a pairing screen.
	$effect(() => {
		if (phase !== 'signedIn') return;
		const recheck = setInterval(() => void check(), 10_000);
		return () => clearInterval(recheck);
	});

	// Live updates and housekeeping while paired.
	$effect(() => {
		if (phase !== 'paired') return;
		const disconnect = connectRealtime();
		// One function for all of them, so a reconnect checks once.
		const recheck = () => void check();
		const offDevice = onEvent('core.device.', recheck);
		// The server ended the socket (revoked, changed) or will not open one.
		const offDoubt = onSessionDoubt(recheck);
		const offMembers = onEvent('core.member.', () => void loadMembers());
		const offFeatures = onEvent('core.features.', recheck);
		// The server restarted with other extensions: nobody types on a display, so it reloads.
		const offChanged = onExtensionsChanged(() => location.reload());
		// A theme was installed, changed or chosen for this display.
		const offThemes = onEvent('core.themes.', recheck);
		// Family language, region formats or time zone changed, or a language pack was updated.
		const offFamily = onEvent('core.family.', recheck);
		const offLanguages = onEvent('core.languages.', () =>
			loadLanguages().then(() => setLocale(getLocale(), { force: true })),
		);
		const clock = setInterval(() => {
			now = new Date();
			advance(now.getTime());
		}, 1000);
		// Revoking or changing this display shows up within a minute even if an event was missed;
		// Today and the widgets read again every five minutes as a safety net for missed events.
		let ticks = 0;
		const housekeeping = setInterval(() => {
			void check();
			if (++ticks % 5 === 0) refreshKey++;
		}, 60_000);
		return () => {
			disconnect();
			offDevice();
			offDoubt();
			offMembers();
			offFeatures();
			offChanged();
			offThemes();
			offFamily();
			offLanguages();
			clearInterval(clock);
			clearInterval(housekeeping);
		};
	});

	/** The contributions of a display slot this display may show, in `order`. */
	function visible<
		S extends 'display.widget' | 'display.status' | 'display.page' | 'display.corner',
	>(slot: S) {
		const held = me?.capabilities ?? [];
		return enabledOnly(
			contributions.slots.filter((c) => c.slot === slot),
			me?.disabledExtensions ?? [],
		)
			.filter((c) => !c.requires || held.includes(c.requires))
			.toSorted((a, b) => (a.order ?? 0) - (b.order ?? 0)) as SlotContribution<S>[];
	}
	const widgets = $derived(visible('display.widget'));

	/**
	 * What the screen had no room for, told to the server so Settings → Devices can say it. Sent
	 * when it changes, and again with every refresh (the server keeps it in memory only).
	 */
	let reported: string | null = null;
	$effect(() => {
		void refreshKey;
		reported = null;
	});
	/** The latest fit of Today, told when Today is on screen (not while a page is). */
	let latestFit: string[] | null = null;
	function reportFit(leftOut: string[]) {
		latestFit = leftOut;
		if (onToday) sendFit(leftOut);
	}
	$effect(() => {
		if (onToday && latestFit) sendFit(latestFit);
	});
	function sendFit(leftOut: string[]) {
		const said = JSON.stringify(leftOut);
		if (said === reported) return;
		reported = said;
		void api
			.GET('/api/v1/core/displays/me/fit', { params: { query: { leftOut: leftOut.join(',') } } })
			.catch(() => {
				// Not said this time; the next fit or refresh says it again.
				reported = null;
			});
	}
	const statuses = $derived(visible('display.status'));

	/* ───────────── pages between Today's turns ───────────── */

	/** The pages to show, in the order chosen; an id this display cannot show is skipped. */
	const pages = $derived.by(() => {
		const available = visible('display.page');
		return (me?.rotation?.pages ?? []).flatMap((id) => available.find((c) => c.id === id) ?? []);
	});
	const rotationConfig = $derived<RotationConfig>({
		todaySeconds: me?.rotation?.todaySeconds ?? 120,
		pageSeconds: me?.rotation?.pageSeconds ?? 30,
		backSeconds: me?.rotation?.backSeconds ?? 120,
	});
	let rotation = $state<RotationState>(startRotation(Date.now()));
	/** The ambient layers that cover the screen now: the rotation holds, on Today, while any does. */
	const covering = new SvelteSet<string>();
	/** The screen is in its dark hours: black over everything, and no photos are mounted. */
	let asleep = $state(false);
	const held = $derived(covering.size > 0 || asleep);
	// Black, the rotation holds on Today; it starts again from Today when the screen wakes.
	$effect(() => {
		void asleep;
		untrack(() => (rotation = startRotation(Date.now())));
	});
	/** 0 is Today; a screen whose page is gone is Today too. */
	const shownIndex = $derived(rotation.index <= pages.length ? rotation.index : 0);
	const onToday = $derived(shownIndex === 0);

	/* ───────────── marks in the top corner ───────────── */

	const corner = $derived(visible('display.corner'));
	const cornerScreen = $derived<DisplayScreen>(
		asleep ? 'asleep' : covering.size > 0 ? 'slideshow' : onToday ? 'today' : 'page',
	);
	/** What each mark says it draws: room is kept above Today and the pages only for those. */
	let marks = $state<Record<string, { today: boolean; page: boolean }>>({});
	const room = $derived({
		today: corner.some((mark) => marks[mark.id]?.today),
		page: corner.some((mark) => marks[mark.id]?.page),
	});
	/** Pages are mounted the first time they are shown and stay mounted. */
	const mounted = new SvelteSet<string>();
	$effect(() => {
		const page = pages[shownIndex - 1];
		if (page) mounted.add(page.id);
	});

	function advance(at: number) {
		if (held) return;
		rotation = tick(rotation, at, rotationConfig, pages.length);
	}
	function onAmbient(id: string, active: boolean) {
		if (active) covering.add(id);
		else covering.delete(id);
		// Under ambient mode, and when it ends, the rotation starts again from Today.
		rotation = startRotation(Date.now());
	}
	/** A touch anywhere holds the screen, so a page is not taken away while it is read. */
	function holdOnTouch() {
		if (pages.length === 0 || held) return;
		rotation = touch(rotation, Date.now(), rotationConfig);
	}

	const SWIPE_PX = 60;
	let swipeFrom: { x: number; y: number } | null = null;
	function swipeStart(event: PointerEvent) {
		swipeFrom = pages.length > 0 && !held ? { x: event.clientX, y: event.clientY } : null;
	}
	function swipeEnd(event: PointerEvent) {
		const from = swipeFrom;
		swipeFrom = null;
		if (!from || pages.length === 0 || held) return;
		const dx = event.clientX - from.x;
		const dy = event.clientY - from.y;
		if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < Math.abs(dy)) return;
		// Dragging towards where the text starts brings the next screen.
		const forward = dx < 0 === (getComputedStyle(document.documentElement).direction !== 'rtl');
		rotation = step(
			{ ...rotation, index: shownIndex },
			forward ? 1 : -1,
			Date.now(),
			rotationConfig,
			pages.length,
		);
	}
	/** The page on screen has the whole screen: what the display draws over it reads on a photo. */
	const bleeding = $derived(pages[shownIndex - 1]?.bleed === true);
	const pageName = (page: { id: string; labelKey?: string }) =>
		page.labelKey ? tDynamic(page.labelKey) : page.id;
	/** One dot per screen, Today first. */
	const dots = $derived([
		{ id: 'today', name: t('display_page_today') },
		...pages.map((page) => ({ id: page.id, name: pageName(page) })),
	]);
	/** Nothing granted that the display could show: it says where to choose. */
	const empty = $derived(
		widgets.length === 0 &&
			statuses.length === 0 &&
			!familyModeCapabilities().some((c) => me?.capabilities.includes(c)),
	);

	const ambient = $derived(
		enabledOnly(
			contributions.slots.filter((c) => c.slot === 'display.ambient'),
			me?.disabledExtensions ?? [],
		) as SlotContribution<'display.ambient'>[],
	);

	const zone = $derived(me?.timeZone);
	// Written the family's way (date locale and hour cycle), the same as Today's times.
	const time = $derived(
		formatTime(
			now.getTime(),
			zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
			shownDateLocale(),
			me?.hourCycle,
		),
	);
	const date = $derived(
		new Intl.DateTimeFormat(shownDateLocale(), {
			weekday: 'long',
			day: 'numeric',
			month: 'long',
			...(zone && { timeZone: zone }),
		}).format(now),
	);
</script>

<svelte:head><title>{t('display_title')}</title></svelte:head>

{#snippet status()}
	{#key refreshKey}
		{#each statuses as pill (pill.id)}
			{#await trackWork(pill.component()) then mod}
				<mod.default />
			{/await}
		{/each}
	{/key}
{/snippet}

{#snippet foot(shown: (index: number) => boolean, rows: () => number | undefined)}
	{#if empty}
		<p class="bg-idle text-ink-soft rounded-lg px-4 py-3 text-lg">{t('display_empty')}</p>
	{/if}
	{#key refreshKey}
		{#each widgets as widget, i (widget.id)}
			<!-- Every widget stays mounted; one the screen has no room for is only not shown. -->
			<div class="widget" class:gone={!shown(i)} data-widget={widget.id}>
				{#await trackWork(widget.component()) then mod}
					<mod.default rows={rows()} />
				{/await}
			</div>
		{/each}
	{/key}
{/snippet}

{#if phase === 'loading' && unreachable}
	<UnreachableClock last={readLastClock()} />
{:else if phase === 'loading'}
	<main class="bg-wall text-ink-soft min-h-viewport grid place-items-center text-2xl">
		{t('display_loading')}
	</main>
{:else if phase === 'signedIn'}
	<main class="bg-wall text-ink min-h-viewport grid place-items-center p-8">
		<div class="grid max-w-2xl gap-4 text-center">
			<h1 class="text-4xl font-extrabold">{t('display_signed_in_title')}</h1>
			<p class="text-ink-soft text-xl">{t('display_signed_in_text')}</p>
			<a href="/" class="text-info text-xl font-bold underline">{t('display_signed_in_back')}</a>
		</div>
	</main>
{:else if phase === 'unpaired'}
	{#key pairKey}
		<PairScreen
			onpaired={() => {
				justPaired = true;
				void check();
			}}
		/>
	{/key}
{:else}
	<!-- A wall display is never scrolled: Today fits the screen (FamilyToday), nothing runs past it. -->
	<main
		class="bg-wall text-ink h-viewport relative overflow-hidden"
		class:rotating={pages.length > 0}
		onpointerdown={(event) => {
			holdOnTouch();
			swipeStart(event);
		}}
		onpointerup={swipeEnd}
		onpointercancel={() => (swipeFrom = null)}
	>
		<!-- Today in family mode, one type step larger than on a person's screen (FamilyToday). -->
		<div
			class="family @container/today"
			class:roomy={room.today}
			class:layer={pages.length > 0}
			class:off={pages.length > 0 && !onToday}
			inert={pages.length > 0 && !onToday}
		>
			{#if me && membersLoaded}
				{#key `${me.showNames}:${me.textSize}`}
					<FamilyToday
						style={appearance.style}
						scale={TEXT_SCALE[me.textSize]}
						showNames={me.showNames}
						disabledExtensions={() => me?.disabledExtensions ?? []}
						hidden={() => me?.hidden ?? []}
						layout={() => me?.layout ?? null}
						reloadKey={refreshKey}
						topRoom={room.today}
						{status}
						{foot}
						onfit={reportFit}
					/>
				{/key}
			{/if}
		</div>

		<!-- Pages: full-screen layers over the same box, only the current one visible. -->
		{#each pages as page, i (page.id)}
			{#if mounted.has(page.id)}
				{@const current = shownIndex === i + 1}
				<section
					class="layer {page.bleed ? '' : 'family page'}"
					class:roomy={room.page && !page.bleed}
					style:--display-corner={page.bleed && room.page ? '36px' : undefined}
					class:off={!current}
					inert={!current}
					aria-hidden={!current}
					data-page={page.id}
					data-testid="display-page"
				>
					{#if page.bleed}
						<h1 class="sr-only">{pageName(page)}</h1>
					{:else}
						<header class="phead">
							<h1 class="type-page truncate">{pageName(page)}</h1>
							<span class="flex items-baseline gap-3">
								{#if me?.familyName}<span class="text-ink-soft text-sm">{me.familyName}</span>{/if}
								<time class="type-figure">{time}</time>
							</span>
						</header>
					{/if}
					<div class={page.bleed ? 'absolute inset-0' : 'pbody'}>
						{#await trackWork(page.component()) then mod}
							<mod.default shown={current} />
						{/await}
					</div>
				</section>
			{/if}
		{/each}

		{#if pages.length > 0 && !held}
			<!-- Where the screen is in its turn; a tap on a dot goes there. -->
			<nav class="dots" aria-label={t('display_pages_label')} data-testid="display-dots">
				<div class="track" class:onphoto={bleeding}>
					{#each dots as dot, i (dot.id)}
						<button
							type="button"
							class="pagedot"
							aria-label={dot.name}
							aria-current={shownIndex === i ? 'true' : undefined}
							onclick={() => (rotation = goTo(i, Date.now(), rotationConfig))}
						>
							<span
								class="{bleeding ? 'day bg-on-color' : 'bg-ink'} {shownIndex === i
									? ''
									: bleeding
										? 'opacity-45'
										: 'opacity-30'}"
							></span>
						</button>
					{/each}
				</div>
			</nav>
		{/if}

		{#if me?.familyName && onToday}
			<p
				class="text-ink-soft absolute start-4 top-1 text-[0.6875rem] opacity-70"
				data-testid="display-family-name"
			>
				{me.familyName}
			</p>
		{/if}

		{#if !bleeding}
			<p class="text-ink-soft absolute end-3 bottom-1.5 text-[0.6875rem] opacity-60">
				{me?.name}{unreachable ? ` · ${t('display_unreachable')}` : ''}
			</p>
		{/if}

		{#if corner.length > 0}
			<!-- Over ambient mode (z-60); the dark hours are a modal dialog and cover it. -->
			<div
				class="pointer-events-none absolute end-2 top-1 z-[61] flex gap-1"
				class:invisible={asleep}
				data-testid="display-corner"
			>
				{#each corner as mark (mark.id)}
					{#await trackWork(mark.component()) then mod}
						<mod.default screen={cornerScreen} report={(shows) => (marks[mark.id] = shows)} />
					{/await}
				{/each}
			</div>
		{/if}

		<!-- Ambient mode: contributed by an extension, covers Today after a while idle. -->
		{#each asleep ? [] : ambient as layer (layer.id)}
			{#await trackWork(layer.component()) then mod}
				<mod.default
					{time}
					{date}
					idle={pages.length === 0}
					onactive={(active: boolean) => onAmbient(layer.id, active)}
				/>
			{/await}
		{/each}
		<SleepCover
			hours={me?.sleep ?? null}
			timeZone={me?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone}
			locale={shownDateLocale()}
			hourCycle={me?.hourCycle ?? 'h23'}
			bind:dark={asleep}
		>
			<!-- Only marks that ask for it: dimmed, in the night colors, so they read on black. -->
			<div class="dark pointer-events-none absolute end-2 top-1 flex gap-1 opacity-50">
				{#each corner.filter((mark) => mark.asleep) as mark (mark.id)}
					{#await mark.component() then mod}
						<mod.default screen="asleep" />
					{/await}
				{/each}
			</div>
		</SleepCover>
	</main>
{/if}

<style>
	.family {
		height: 100%;
		padding: 20px 16px 24px;
	}
	@media (min-width: 1024px) {
		.family {
			padding: 28px 40px 28px;
		}
	}
	/* Room above Today or a page where something is drawn in the top corner. */
	.family.roomy {
		padding-top: 36px;
	}
	/* With pages, Today and each page are layers of one box and only one is visible; switching is a
	   short cross-fade. The bottom keeps room for the dots. */
	.layer {
		position: absolute;
		inset: 0;
		transition: opacity 300ms ease;
	}
	.layer.off {
		opacity: 0;
		visibility: hidden;
		pointer-events: none;
		transition:
			opacity 300ms ease,
			visibility 0s linear 300ms;
	}
	@media (prefers-reduced-motion: reduce) {
		.layer,
		.layer.off {
			transition: none;
		}
	}
	.rotating .family {
		padding-bottom: 40px;
	}
	.page {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	.phead {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 24px;
	}
	.phead h1 {
		min-width: 0;
	}
	.phead time {
		white-space: nowrap;
	}
	.pbody {
		flex: 1;
		min-height: 0;
		position: relative;
		overflow: hidden;
	}
	.dots {
		position: absolute;
		inset-inline: 0;
		bottom: 0;
		z-index: 30;
		display: flex;
		justify-content: center;
		pointer-events: none;
	}
	.track {
		display: flex;
		position: relative;
	}
	/* On a photo the dots stand on a dark pill, so they read on a white one too. The pill is as
	   wide as the row of targets, whose margins overlap. */
	.track.onphoto::before {
		content: '';
		position: absolute;
		inset-inline: 0;
		top: 12px;
		height: 20px;
		border-radius: 9999px;
		background: color-mix(in srgb, var(--backdrop) 55%, transparent);
	}
	.pagedot {
		position: relative;
		pointer-events: auto;
		display: grid;
		place-items: center;
		/* 8 px dots 12 px apart, each a 44 px touch target (the targets overlap their margins). */
		width: 44px;
		height: 44px;
		margin-inline: -12px;
		border: 0;
		background: none;
		padding: 0;
	}
	.pagedot > span {
		width: 8px;
		height: 8px;
		border-radius: 9999px;
	}
	.widget {
		min-width: 0;
	}
	.widget:empty,
	.gone {
		display: none;
	}
</style>
