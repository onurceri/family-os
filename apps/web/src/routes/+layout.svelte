<script lang="ts">
	import '../app.css';
	import { goto } from '$app/navigation';
	import { navigating, page } from '$app/state';
	import { ChevronLeft, Ellipsis } from '@lucide/svelte';
	import { onMount, untrack } from 'svelte';
	import {
		bootLanguage,
		getDirection,
		getLocale,
		loadLanguages,
		setLocale,
		t,
		tDynamic,
	} from '#lib/i18n.svelte.js';
	import { appearance } from '#lib/appearance.svelte.js';
	import { awaiting } from '#lib/awaiting.svelte.js';
	import { roleManagers } from '#lib/role-managers.svelte.js';
	import { notifications } from '#lib/notifications.svelte.js';
	import { offline } from '#lib/offline.svelte.js';
	import OfflineStatus from '#lib/OfflineStatus.svelte';
	import PendingRestart from '#lib/PendingRestart.svelte';
	import { showsRestartLine } from '#lib/pending-restart.js';
	import { pendingRestart } from '#lib/pending-restart.svelte.js';
	import NotificationsBell from '#lib/NotificationsBell.svelte';
	import Sidebar from '#lib/Sidebar.svelte';
	import SettingsPane from '#lib/SettingsPane.svelte';
	import { signOut } from '#lib/auth.js';
	import { rememberReturn, takeReturn } from '#lib/return-to.js';
	import {
		APP_SETTINGS,
		appPageFor,
		buildNav,
		isSettingsPath,
		type NavItem,
		settingsOwner,
		TODAY,
	} from '#lib/nav.js';
	import NoAccess from '#lib/NoAccess.svelte';
	import { OPEN, pageAccess } from '#lib/page-access.js';
	import { connectRealtime, onEvent, onReconnect, onSessionDoubt } from '#lib/realtime.js';
	import { onExtensionsChanged } from '#lib/server-changes.js';
	import { accessBook } from '#lib/access.svelte.js';
	import { session } from '#lib/session.svelte.js';
	import { offersDeviceCover } from '#lib/device-cover.js';
	import { enableServiceWorkerUpdates } from '#lib/sw-update.js';
	import { applyTextSize, dayNight, followDayNight, textSize } from '#lib/theme.svelte.js';
	import { signOutConfirm } from '#lib/sign-out-confirm.svelte.js';
	import { toasts } from '#lib/toast.svelte.js';
	import { isStale, refusalKey, refusalOfError } from '#lib/refusal.js';
	import { addPlacesFor, shareFor } from '#lib/contributions.js';
	import {
		contributions,
		enabledOnly,
		isAppPath,
		keepExtensionsOffline,
		ownerOf,
		pageFor,
	} from '#lib/extensions.js';
	import { family } from '#lib/family.svelte.js';
	import { familyDateLocale } from '#lib/format.svelte.js';
	import { api } from '#lib/api.js';
	import SleepCover from '#lib/SleepCover.svelte';
	import { dateLocale as formatDateLocale, type HourCycle } from '@famos/time';
	import { bootGuard, bootState } from '#lib/boot-failure.svelte.js';
	import BootFailed from '#lib/BootFailed.svelte';
	import LoadingMark from '#lib/LoadingMark.svelte';
	import { netActivity, shellState } from '#lib/net-activity.svelte.js';
	import PageGate from '#lib/PageGate.svelte';
	import PreviewBar from '#lib/PreviewBar.svelte';
	import { provideAppContext } from '@famos/ui/app';
	import { Button } from '@famos/ui/button';
	import { Avatar, beginWork, Dialog, Toast, withShortNames } from '@famos/ui/famos';
	import Slot from '@famos/ui/slot';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	// The app has taken over from the shell's own loading mark (app.html).
	onMount(() => document.getElementById('boot-mark')?.remove());

	// Counts reads in flight, so a page can stay hidden until its first data is in (PageGate).
	netActivity.install();
	// A refused change means the role changed since the controls were drawn: read it again.
	let lastRefused = 0;
	netActivity.onForbidden = (reason) => {
		// Said once, in words, whoever asked: a page, an extension or the offline queue.
		// Not before sign-in: a wrong code there is the form's to explain.
		if (session.status !== 'ready') return;
		toasts.refuse(tDynamic(`app:${refusalKey(reason)}`));
		if (Date.now() - lastRefused < 3000) return;
		lastRefused = Date.now();
		void session.refresh();
	};
	// The session ended elsewhere (signed out, a new PIN): ask again, which leads to sign-in.
	let askingWhoAmI = false;
	netActivity.onUnauthenticated = () => {
		// One at a time: the question itself is answered 401 when nobody is signed in.
		if (session.status !== 'ready' || askingWhoAmI) return;
		askingWhoAmI = true;
		void session.refresh().finally(() => (askingWhoAmI = false));
	};
	// Someone else saved the same thing first: said once, in words, so the page's own "try again"
	// gives way to it (a second try would be refused the same).
	netActivity.onStale = () => {
		if (session.status === 'ready') toasts.refuse(t('changed_meanwhile'));
	};
	// A navigation on its way is work too: the page it leads to (a list's first item opening by
	// itself) only starts its reads once it has arrived.
	$effect(() => {
		if (navigating.to) return beginWork();
	});

	const PUBLIC = new Set(['/setup', '/login']);
	/**
	 * Without a session there is one page to be on: setup on a new instance, sign-in otherwise.
	 * Any other page waits for the guard's redirect unrendered, so it never starts its reads (and
	 * their 401s) on the way.
	 */
	const signedOutPage = $derived(
		session.status === 'setup' ? '/setup' : session.status === 'anonymous' ? '/login' : null,
	);
	/** Long enough to be seen by someone who looks away for a while; a newer notice replaces it. */
	const CHANGED_TOAST_MS = 5 * 60_000;
	const MORE: NavItem = { id: 'core.more', path: '/more', labelKey: 'nav_more', icon: Ellipsis };

	const nav = $derived(
		buildNav((capability) => session.can(capability), session.disabledExtensions),
	);
	const path = $derived(page.url.pathname);
	// The family display is its own world: no sign-in, no navigation, its own data.
	const isDisplay = $derived(path === '/display' || path.startsWith('/display/'));
	// The dark hours of this browser when it is a family device: from the session once someone is
	// signed in, else asked of the server (a device has no one signed in on its names list).
	type SleepHours = { from: string; until: string } | null;
	let signedOutSleep = $state<{
		sleep: SleepHours;
		timeZone: string;
		formatLocale: string;
		hourCycle: HourCycle;
	} | null>(null);
	$effect(() => {
		if (isDisplay || session.status !== 'anonymous') {
			signedOutSleep = null;
			return;
		}
		let live = true;
		const read = async () => {
			try {
				const res = await api.GET('/api/v1/core/device/sleep');
				if (live) signedOutSleep = res.data ?? null;
			} catch {
				// Keep what we know; the next read tries again.
			}
		};
		void read();
		// Nobody is signed in, so no live update reaches this page: it asks now and then.
		const again = setInterval(() => void read(), 5 * 60_000);
		return () => {
			live = false;
			clearInterval(again);
		};
	});
	/** What the sleep cover needs; null on a browser that is not a family device. */
	const sleepView = $derived.by(() => {
		if (isDisplay) return null;
		const device = session.status === 'ready' ? session.me?.device : null;
		if (device)
			return {
				hours: device.sleep,
				timeZone: family.timeZone,
				locale: familyDateLocale(),
				hourCycle: family.hourCycle,
			};
		if (session.status === 'anonymous' && signedOutSleep)
			return {
				hours: signedOutSleep.sleep,
				timeZone: signedOutSleep.timeZone,
				locale: formatDateLocale(
					getLocale(),
					signedOutSleep.formatLocale,
					signedOutSleep.hourCycle,
				),
				hourCycle: signedOutSleep.hourCycle,
			};
		return null;
	});
	/** Whether the screen is black now: the cover that photos would show under mounts none. */
	let asleep = $state(false);
	// Settings mode: the settings list replaces the app sidebar.
	const settingsMode = $derived(!isDisplay && (path === '/more' || isSettingsPath(path)));
	const isActive = (item: NavItem) =>
		item === MORE
			? settingsMode
			: settingsMode
				? false
				: item.path === '/'
					? path === '/'
					: path === item.path || path.startsWith(`${item.path}/`);
	/**
	 * Whether the viewer may open this page, asked once here for every page: the app's own (their
	 * settings entry is their declaration) and the extensions' (their page's `requires`).
	 */
	const access = $derived.by(() => {
		if (session.status !== 'ready') return OPEN;
		const can = (capability: string) => session.can(capability);
		const found = page.route.id === '/[...path]' ? pageFor(path)?.page : undefined;
		return page.route.id === '/[...path]'
			? pageAccess({
					path,
					page: found,
					entries: contributions.nav,
					can,
					switchedOff:
						found !== undefined && session.disabledExtensions.includes(ownerOf(found.id)),
				})
			: pageAccess({ path, page: appPageFor(path), entries: APP_SETTINGS, can });
	});
	const label = (item: NavItem) =>
		item.labelKey.includes(':') ? tDynamic(item.labelKey) : tDynamic(`app:${item.labelKey}`);

	// What extension UIs may use (they cannot import the app's modules).
	provideAppContext({
		t: (key, options) => tDynamic(key, options),
		locale: () => getLocale(),
		formatLocale: () => family.formatLocale,
		dateLocale: familyDateLocale,
		weekStart: () => family.weekStart,
		hourCycle: () => family.hourCycle,
		temperatureUnit: () => family.temperatureUnit,
		members: () => family.members,
		me: () =>
			session.me
				? {
						id: session.me.id,
						displayName: session.me.displayName,
						color: session.me.color,
						photoUrl: session.me.photoUrl,
						roleId: session.me.roleId,
						nextUp: session.me.nextUp,
					}
				: null,
		timeZone: () => family.timeZone,
		familyAddress: () => family.familyAddress,
		onEvent,
		draftPresenter: (actionId) => contributions.presenters.get(actionId),
		fullSignIn: () => session.me?.fullSignIn === true,
		can: (capability) => session.can(capability),
		slots: (name) =>
			enabledOnly(
				contributions.slots.filter(
					(c) => c.slot === name && (!c.requires || session.can(c.requires)),
				),
				session.disabledExtensions,
			) as never,
		isAppPath: (path) => isAppPath(path, session.disabledExtensions),
		share: () =>
			shareFor(contributions.share, {
				can: (capability) => session.can(capability),
				disabledExtensions: session.disabledExtensions,
			}),
		addPlaces: () =>
			addPlacesFor(contributions.nav, {
				can: (capability) => session.can(capability),
				disabledExtensions: session.disabledExtensions,
				access: (actionId) => accessBook.access(actionId),
			}),
		toast: (message, action) => toasts.show(message, action),
		failureText: (error, fallback) => {
			if (isStale(error)) return t('changed_meanwhile');
			const refusal = refusalOfError(error);
			return refusal ? tDynamic(`app:${refusalKey(refusal.reason)}`) : fallback;
		},
		sentForApproval: () => {
			const place = shareFor(contributions.share, {
				can: (capability) => session.can(capability),
				disabledExtensions: session.disabledExtensions,
			});
			toasts.show(
				t('draft_sent_for_approval'),
				place && { label: t('draft_sent_show'), run: () => void goto(place.path) },
			);
		},
		access: (actionId) => accessBook.access(actionId),
		accessFor: (actionId, input) => accessBook.accessFor(actionId, input),
		approval: (actionId, input) => {
			const answer =
				input === undefined ? accessBook.access(actionId) : accessBook.accessFor(actionId, input);
			return answer === 'suggest'
				? { note: t('draft_approval_note'), saveLabel: t('send_for_approval') }
				: undefined;
		},
		awaitsApproval: (id) => awaiting.has(id),
		awaitedChange: (id) => awaiting.get(id),
		awaitedNew: (actionIds, aboutId) => awaiting.added(actionIds, aboutId),
		roleManagers: () => roleManagers.list(),
		runAction: (actionId, input, options) => offline.run(actionId, input, options),
		waiting: () => offline.waitingChanges(),
		offline: () => offline.showingOld,
		query: () => new URLSearchParams(page.url.search),
		setQuery: (changes, options) => {
			const url = new URL(page.url.href);
			for (const [key, value] of Object.entries(changes)) {
				if (value === null) url.searchParams.delete(key);
				else url.searchParams.set(key, value);
			}
			void goto(`${url.pathname}${url.search}`, {
				replace: options?.replace ?? false,
				// A query only changes what the page shows: focus and scroll stay, so a panel opened by
				// it returns the focus to its button.
				reset: false,
			});
		},
	});

	// The language of someone who has not signed in: what they chose here, else their browser's.
	// The display chooses its own (the family's) from its pairing.
	$effect(() => {
		if (!isDisplay && session.status !== 'ready' && session.status !== 'loading')
			void bootLanguage(() => session.status !== 'ready');
	});
	// Signed in: the person's own language, else the family's. Only the code matters: a
	// session or family read again with the same language loads nothing again.
	const shellLanguage = $derived(
		isDisplay || session.status !== 'ready' || !family.loaded
			? null
			: (session.me?.locale ?? family.locale),
	);
	$effect(() => {
		if (session.status !== 'ready') shellState.languageReady = false;
	});
	$effect(() => {
		const code = shellLanguage;
		if (code === null) return;
		void loadLanguages()
			.then(() => setLocale(code))
			.finally(() => {
				shellState.languageReady = true;
			});
	});
	// The shell (navigation, the page) waits for the language and the family's formats, so it never
	// draws in English and a 12-hour clock first and then again (6 s at most, then it shows as is).
	let shellGaveUp = $state(false);
	const shellReady = $derived((family.loaded && shellState.languageReady) || shellGaveUp);
	$effect(() => {
		if (session.status !== 'ready' || untrack(() => shellReady)) return;
		const timer = setTimeout(() => (shellGaveUp = true), 6000);
		return () => clearTimeout(timer);
	});
	// Errors after this point are not a failed start; one before it is shown instead of the mark.
	$effect(() => {
		if (isDisplay) {
			// The display has no session to wait for: a few seconds of running is its start.
			const timer = setTimeout(() => bootGuard.up(), 5000);
			return () => clearTimeout(timer);
		}
		const showing = session.status === 'ready' ? shellReady : path === signedOutPage;
		if (showing && !untrack(() => bootState.failed)) bootGuard.up();
	});
	$effect(() => {
		document.documentElement.lang = getLocale();
		document.documentElement.dir = getDirection();
	});
	// The theme: the person's own, else the family's; before sign-in the family's.
	// It follows who is signed in; the display picks its own from its pairing.
	$effect(() => {
		if (isDisplay || session.status === 'loading') return;
		void session.me?.id;
		void appearance.refresh();
	});
	// Trying a style or a theme (Settings → Appearance) lasts across pages until it is decided; it
	// ends when the person signs out or someone else signs in.
	let previewOwner: string | null = null;
	$effect(() => {
		if (isDisplay) return;
		if (session.status === 'anonymous' || session.status === 'setup') {
			appearance.endPreviews();
			previewOwner = null;
			return;
		}
		const id = session.me?.id;
		if (!id) return;
		if (previewOwner !== null && previewOwner !== id) appearance.endPreviews();
		previewOwner = id;
	});
	/** The preview bar takes room at the foot of every page. */
	const previewBar = $derived(
		appearance.previewingStyle !== null ||
			(appearance.previewing !== null && !appearance.previewingForFamily),
	);

	// Keyboard shortcuts: n Quick add, g t Today, g and the key a navigation entry names
	// (`shortcut`). "/" focuses search on the pages that have one. Ignored while typing.
	let goPending = false;
	let goTimer: ReturnType<typeof setTimeout> | undefined;
	function shortcuts(e: KeyboardEvent) {
		if (isDisplay || session.status !== 'ready') return;
		if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
		const el = e.target as HTMLElement | null;
		if (el?.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]'))
			return;
		if (document.querySelector('[role="dialog"], [role="menu"]')) return;
		if (goPending) {
			goPending = false;
			clearTimeout(goTimer);
			const target =
				e.key === 't' ? '/' : (nav.primary.find((i) => i.shortcut === e.key)?.path ?? null);
			if (target) {
				e.preventDefault();
				void goto(target);
			}
			return;
		}
		if (e.key === 'g') {
			goPending = true;
			goTimer = setTimeout(() => (goPending = false), 1200);
		} else if (e.key === 'n') {
			const button = [
				...document.querySelectorAll<HTMLElement>('[data-testid="quick-add-button"]'),
			].find((b) => b.offsetParent !== null);
			if (button) {
				e.preventDefault();
				button.click();
			}
		}
	}

	/**
	 * Below 1024 px a settings page is one level of a stack: Back goes up to the group's page in
	 * More, and from there to More itself. A page under a settings page (connecting an app) goes
	 * back to that page first.
	 */
	const stackBack = $derived.by(() => {
		if (path.startsWith('/more/')) return { href: '/more', label: t('nav_more') };
		const owner = settingsOwner(
			nav.settings.flatMap((s) => s.items.map((i) => ({ ...i, section: s.section }))),
			path,
		);
		if (owner && path.startsWith(`${owner.path}/`))
			return { href: owner.path, label: label(owner) };
		return owner
			? {
					href: `/more/${owner.section}`,
					label: tDynamic(`app:settings_section_${owner.section}`),
				}
			: { href: '/more', label: t('nav_more') };
	});

	$effect(() => applyTextSize(textSize.size));
	// Re-applied whenever this device's day/night choice or the family's time zone changes.
	$effect(() => {
		void dayNight.mode;
		void family.timeZone;
		return followDayNight(isDisplay);
	});
	$effect(() => enableServiceWorkerUpdates());
	$effect(() => {
		keepExtensionsOffline();
	});
	$effect(() => {
		if (!isDisplay) void session.refresh();
	});

	// Route guard driven by session status.
	$effect(() => {
		if (isDisplay) return;
		if (session.status === 'setup' && path !== '/setup')
			// Keep `?code=` from the setup address printed in the server log.
			void goto(`/setup${page.url.search}`, { replace: true });
		else if (session.status === 'anonymous' && path !== '/login') {
			// An AI app's sign-in link is picked up again once the person has signed in.
			rememberReturn(path);
			void goto('/login', { replace: true });
		} else if (session.status === 'ready' && PUBLIC.has(path))
			void goto(takeReturn() ?? '/', { replace: true });
	});

	// A session that ended (signed out elsewhere, expired) leaves no member's reads cached.
	$effect(() => {
		if (!isDisplay && session.status === 'anonymous') offline.forgetReads();
	});

	// The offline queue: replays waiting changes of the signed-in member.
	$effect(() => {
		if (isDisplay || session.status !== 'ready') return;
		void session.me?.id;
		offline.resync();
		return offline.start();
	});

	// What the signed-in member's own changes wait on, read again when someone else signs in.
	$effect(() => {
		if (isDisplay || session.status !== 'ready') return;
		void session.me?.id;
		untrack(() => void awaiting.refresh());
	});

	// Live updates while signed in.
	$effect(() => {
		if (isDisplay || session.status !== 'ready') return;
		// A person signing in on this device is the one change that reopens the socket (its
		// cookie is theirs); nothing else read below may make the effect run again.
		void session.me?.id;
		return untrack(() => {
			const disconnect = connectRealtime();
			void family.refresh();
			void pendingRestart.refresh();
			// The shell catches up after a reconnect once, below, not once per subscription.
			const shell = { resync: false };
			const off = onEvent(
				'core.member.',
				() => {
					void session.refresh();
					void family.refresh();
				},
				shell,
			);
			// A role's capabilities changed: what the controls offer follows (me and access).
			const offRole = onEvent('core.role.', () => void session.refresh(), shell);
			// Family settings (language, region formats, time zone) changed on another device.
			const offFamily = onEvent('core.family.', () => void family.refresh(), shell);
			const reloadLanguages = () => {
				void loadLanguages().then(() => setLocale(getLocale(), { force: true }));
			};
			// Changes made while the socket was not yet (or no longer) open were missed.
			const offReconnect = onReconnect(() => {
				// Reads the member and what they may do, too.
				void session.refresh();
				void family.refresh();
				void pendingRestart.refresh();
				void appearance.loadThemes();
				void appearance.refresh();
				void awaiting.refresh();
				reloadLanguages();
				void refreshBadges();
			});
			const offDoubt = onSessionDoubt(() => void session.refresh());
			// A language pack was installed, updated or removed: reload the list and the active pack.
			const offLanguages = onEvent(
				'core.languages.',
				() => {
					reloadLanguages();
					void family.refresh();
				},
				shell,
			);
			// A theme was installed, removed or chosen (here or on another device).
			const offThemes = onEvent(
				'core.themes.',
				() => {
					void appearance.loadThemes();
					void appearance.refresh();
				},
				shell,
			);
			// An extension turned on or off changes navigation and capabilities everywhere.
			const offFeatures = onEvent('core.features.', () => void session.refresh(), shell);
			// Changes to extensions wait for a restart; the shell says so to those who may restart.
			const offExtensions = onEvent('core.extensions.', () => void pendingRestart.refresh(), shell);
			// This device's photo switch changed (in Settings, on another device): me says it.
			const offDevice = onEvent('core.device.', () => void session.refresh(), shell);
			// The server restarted with other extensions: this page still runs the old ones. Reloading
			// is the person's choice, so nothing they are typing is lost.
			const offChanged = onExtensionsChanged(() =>
				toasts.show(
					t('extensions_changed'),
					{ label: t('extensions_changed_reload'), run: () => location.reload() },
					CHANGED_TOAST_MS,
				),
			);
			// What the member's own changes wait on: marked where the change was made.
			let awaitTimer: ReturnType<typeof setTimeout> | undefined;
			const offAwaiting = onEvent(
				'core.draft.',
				() => {
					clearTimeout(awaitTimer);
					awaitTimer = setTimeout(() => void awaiting.refresh(), 300);
				},
				shell,
			);
			// Nav badges (e.g. suggestions waiting in Quick add) refresh after any change, debounced.
			void refreshBadges();
			let timer: ReturnType<typeof setTimeout> | undefined;
			const offBadges = onEvent(
				'',
				() => {
					clearTimeout(timer);
					timer = setTimeout(() => void refreshBadges(), 400);
				},
				shell,
			);
			return () => {
				off();
				offRole();
				offFamily();
				offReconnect();
				offDoubt();
				offLanguages();
				offThemes();
				offFeatures();
				offExtensions();
				offDevice();
				offChanged();
				offBadges();
				offAwaiting();
				clearTimeout(timer);
				clearTimeout(awaitTimer);
				disconnect();
			};
		});
	});

	/** The rail is 64 px wide: the first name, as Today's columns show it. */
	const myShortName = $derived(
		withShortNames(family.members).find((m) => m.id === session.me?.id)?.shortName ??
			session.me?.displayName,
	);

	let badges = $state<Record<string, number>>({});
	async function logout() {
		await signOut();
		await session.refresh();
	}
	/** Pages with a count (Quick add); the bell carries the unread notifications. */
	const badgeFor = (item: NavItem) => badges[item.id];
	/** The page a shared thing goes to: the middle of the tab bar and the bright button. */
	const shareItem = $derived(nav.primary.find((item) => item.share));
	const quickCount = $derived(shareItem ? badges[shareItem.id] : undefined);
	const quickTab = $derived(
		enabledOnly(
			contributions.slots.filter(
				(c) => c.slot === 'nav.action' && (!c.requires || session.can(c.requires)),
			),
			session.disabledExtensions,
		).length > 0,
	);
	const tabs = $derived(
		nav.phonePrimary.filter((item) => !quickTab || item.id !== shareItem?.id).slice(0, 2),
	);
	/** On phones the bell lives on Today, so "More" keeps the count as well. */
	const tabBadge = (item: NavItem) => (item.id === MORE.id ? notifications.unread : badgeFor(item));
	async function refreshBadges() {
		void notifications.refresh().catch(() => {});
		const entries = await Promise.all(
			nav.primary
				.flatMap((item) => [item, ...(item.children ?? [])])
				.filter((item) => item.badge)
				.map(
					async (item) =>
						[item.id, await (item.badge as () => Promise<number>)().catch(() => 0)] as const,
				),
		);
		badges = Object.fromEntries(entries);
	}
</script>

<!-- Every page opens whole: hidden until its first data is in (PageGate). The extension pages are
     gated where they are mounted (routes/[...path]), keyed by the page component. A page that is
     not for the viewer is never mounted: they get the one state that says who it is for. -->
{#snippet routed()}
	{#if !access.open}
		{#key path}
			<PageGate>
				<NoAccess
					labelKey={access.labelKey}
					settings={isSettingsPath(path)}
					needsPassword={session.me?.passwordOnly.includes(access.requires) ?? false}
				/>
			</PageGate>
		{/key}
	{:else if page.route.id === '/[...path]'}
		{@render children()}
	{:else}
		{#key page.route.id}<PageGate>{@render children()}</PageGate>{/key}
	{/if}
{/snippet}

{#snippet navLink(item: NavItem, variant: 'tab' | 'rail')}
	{@const active = isActive(item)}
	<a
		href={item.path}
		aria-current={active ? 'page' : undefined}
		class={variant === 'tab'
			? 'flex min-h-12 flex-col items-center justify-center gap-0.5 text-[0.78125rem] font-semibold ' +
				(active ? 'text-primary' : 'text-ink-soft')
			: 'flex w-18 flex-col items-center gap-1 rounded-xl px-1 py-2 text-[0.75rem] font-semibold ' +
				(active ? 'bg-shell-2 text-on-shell' : 'text-shell-soft hover:text-on-shell')}
	>
		<span class="relative">
			{#if item.icon}<item.icon class="size-5" aria-hidden="true" />{/if}
			{#if badgeFor(item)}
				<span
					class="bg-attention text-on-color absolute -top-1.5 -right-2.5 min-w-4 rounded-full px-1 text-center text-[0.625rem] leading-4 font-bold tabular-nums"
					>{badgeFor(item)}<span class="sr-only"> · {t('nav_waiting')}</span></span
				>
			{/if}
		</span>
		<span class="max-w-full truncate">{label(item)}</span>
	</a>
{/snippet}

<!-- A start without a connection tries again by itself once there is one. -->
<svelte:window
	onkeydown={shortcuts}
	ononline={() => session.status === 'offline' && void session.refresh()}
/>

{#if isDisplay}
	{#if bootState.failed}<BootFailed />{:else}{@render children()}{/if}
{:else if session.status === 'ready' && session.me && shellReady}
	<div
		class="min-h-viewport md:grid md:grid-cols-[5.25rem_1fr] {settingsMode
			? 'lg:grid-cols-[14.75rem_18.25rem_1fr]'
			: 'lg:grid-cols-[14.75rem_1fr]'}"
	>
		<!-- Tablets: labelled rail -->
		<nav
			aria-label={t('nav_label')}
			class="bg-shell text-on-shell h-viewport border-edge sticky top-0 z-30 hidden flex-col items-center gap-1 border-r py-4 md:flex lg:hidden"
		>
			<a
				href="/"
				aria-label={t('app_name')}
				class="focus-visible:ring-ring mb-1 grid size-11 place-items-center rounded-xl outline-none focus-visible:ring-2"
			>
				<img src="/favicon.svg" alt="" class="size-[30px] shrink-0" />
			</a>
			<Slot name="nav.action" props={{ variant: 'rail', count: quickCount }} />
			<NotificationsBell mode="popover" placement="right" size={44} frame />
			<div class="h-2"></div>
			{@render navLink(TODAY, 'rail')}
			{#each nav.primary.filter((i) => !quickTab || !i.share) as item (item.id)}{@render navLink(
					item,
					'rail',
				)}{/each}
			{@render navLink(MORE, 'rail')}
			<a
				href="/more"
				class="text-shell-soft mt-auto flex flex-col items-center gap-1 text-[0.75rem] font-semibold"
				aria-label={session.me.displayName}
			>
				<Avatar
					name={session.me.displayName}
					color={session.me.color}
					photo={session.me.photoUrl}
					size={36}
				/>
				<span class="max-w-16 truncate">{myShortName}</span>
			</a>
		</nav>

		<Sidebar
			{nav}
			today={TODAY}
			more={MORE}
			{isActive}
			{label}
			badge={badgeFor}
			onsignout={logout}
			quickButton={quickTab}
		/>

		{#if settingsMode}
			<SettingsPane {nav} current={path} />
		{/if}

		<!-- The shell keeps only the gutters; every page's width and centring is its `<Page>` frame's
		     (@famos/ui). The gutters are told to the frame as `--shell-*`, so a page that bleeds into
		     them (the Board) or fills the window (the Assistant) follows them, the preview bar too. -->
		<main
			class="w-full min-w-0 [--shell-top:1.5rem] [--shell-x:1rem] lg:[--shell-top:2rem] lg:[--shell-x:2.5rem] {previewBar
				? '[--shell-bottom:13rem] md:[--shell-bottom:7rem]'
				: '[--shell-bottom:9rem] md:[--shell-bottom:2.5rem]'} {settingsMode && path !== '/more'
				? 'max-md:[--head-pull:0px]'
				: ''} px-(--shell-x) pt-(--shell-top) pb-(--shell-bottom)"
		>
			<div class="shell-notices">
				<OfflineStatus /><PendingRestart
					show={showsRestartLine({
						can: session.can('core.extensions.manage'),
						needed: pendingRestart.needed,
						path,
						today: TODAY.path,
						settingsMode,
					})}
				/>{#if settingsMode && path !== '/more'}
					<a
						href={stackBack.href}
						data-testid="stack-back"
						class="text-ink-soft hover:text-ink focus-visible:ring-ring max-md:bg-shell max-md:text-shell-soft max-md:hover:text-on-shell -mt-2 mb-3 flex min-h-11 w-fit items-center gap-1 rounded-xl pe-3 text-[0.9375rem] font-semibold outline-none focus-visible:ring-2 max-md:-mx-(--shell-x) max-md:-mt-(--shell-top) max-md:-mb-px max-md:w-auto max-md:rounded-none max-md:px-3 max-md:pt-2 lg:hidden"
					>
						<ChevronLeft class="size-5" aria-hidden="true" />{stackBack.label}
					</a>
				{/if}
			</div>
			{@render routed()}
		</main>

		<!-- Phones: bottom tabs -->
		<nav
			aria-label={t('nav_label')}
			class="bg-surface fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t px-1 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:hidden"
			style:grid-template-columns="repeat({tabs.length + (quickTab ? 3 : 2)}, minmax(0, 1fr))"
		>
			{@render navLink(TODAY, 'tab')}
			{#each tabs.slice(0, 1) as item (item.id)}{@render navLink(item, 'tab')}{/each}
			{#if quickTab}
				<div class="grid place-items-center">
					<Slot name="nav.action" props={{ variant: 'tab', count: quickCount }} />
				</div>
			{/if}
			{#each tabs.slice(1) as item (item.id)}{@render navLink(item, 'tab')}{/each}
			{@render navLink(MORE, 'tab')}
		</nav>

		<PreviewBar />
		<!-- On a family device, what covers the app when nobody has touched it for a while. The app
		     stays mounted underneath, so a touch brings it back exactly as it was. -->
		{#if offersDeviceCover(session.me) && !asleep}<Slot name="device.ambient" />{/if}
		<!-- A page's code on its way (slow network): the same late, quiet mark as a slow load. -->
		{#if navigating.to}<LoadingMark />{/if}
	</div>
{:else}
	<!-- Signing in and setting up fill the window by themselves. -->
	<main class={path === signedOutPage ? '' : 'mx-auto max-w-5xl px-4 py-6'}>
		{#if bootState.failed}
			<BootFailed />
		{:else if session.status === 'loading' || session.status === 'ready'}
			<!-- Nothing until the session, the language and the family's formats are known; the
			     indicator only shows if this takes long. -->
			<LoadingMark />
		{:else if session.status === 'offline'}
			<div class="grid justify-items-start gap-3">
				<p class="text-destructive" role="status">{t('offline_start')}</p>
				<Button variant="outline" onclick={() => void session.refresh()}
					>{t('boot_failed_retry')}</Button
				>
			</div>
		{:else if path === signedOutPage}
			{@render routed()}
		{/if}
	</main>
{/if}

{#if sleepView}
	<SleepCover
		hours={sleepView.hours}
		timeZone={sleepView.timeZone}
		locale={sleepView.locale}
		hourCycle={sleepView.hourCycle}
		bind:dark={asleep}
	/>
{/if}

<Dialog
	open={signOutConfirm.count !== null}
	title={t('sign_out_discard_title')}
	description={t('sign_out_discard_hint', { count: signOutConfirm.count ?? 0 })}
	onclose={() => signOutConfirm.answer(false)}
>
	{#snippet actions()}
		<Button variant="ghost" data-autofocus onclick={() => signOutConfirm.answer(false)}
			>{t('cancel')}</Button
		>
		<Button variant="danger" onclick={() => signOutConfirm.answer(true)}
			>{t('sign_out_discard_confirm')}</Button
		>
	{/snippet}
</Dialog>

{#if toasts.current}
	{#key toasts.current.id}
		<Toast
			message={toasts.current.message}
			actionLabel={toasts.current.actionLabel}
			onaction={toasts.current.onaction}
			onhold={() => toasts.hold()}
			onrelease={() => toasts.release()}
		/>
	{/key}
{/if}
