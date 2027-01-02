<script lang="ts">
	import { nextDue, soonestDue } from '@famos/ext-records/contract';
	import { todayIn } from '@famos/time';
	import { FIELD_REASON, focusFirstInvalid, ItemList, SidePanel, openPath } from '@famos/ui/famos';
	import { House } from '@lucide/svelte';
	import { HOME_PRESETS, type Home, type HomePresetId } from '../contract/index.js';
	import { addHome, loadHomes, loadUpcoming } from './data.js';
	import {
		emptyHome,
		freshPicks,
		type HomeFormValue,
		type PresetPicks,
		scheduleFor,
		toHomeFields,
		validateHome,
	} from './form.js';
	import HomeForm from './HomeForm.svelte';
	import { useHome } from './i18n.js';

	/** The Home page: homes (each opens its page with things and services). */
	let {
		selectedId = '',
		adding = false,
		onclosepanel,
		empty = $bindable(false),
		first = $bindable(),
		status = $bindable(),
	}: {
		selectedId?: string;
		/** The page's add button opens the form (in a side panel, or a sheet on phones). */
		adding?: boolean;
		onclosepanel: () => void;
		/** Loaded and nothing there: the page shows its empty state. */
		empty?: boolean;
		/** Where the first one opens (the page opens it on wide windows). */
		first?: string | undefined;
		/** The page's first line: what is coming up next. */
		status?: string | undefined;
	} = $props();
	const { app, t } = useHome();

	let homes = $state<Home[]>([]);
	let loadError = $state(false);
	async function load() {
		try {
			const loadedItems = await loadHomes();
			homes = loadedItems;
			empty = loadedItems.length === 0;
			first = loadedItems[0] ? `/home/${loadedItems[0].id}` : undefined;
			loadError = false;
		} catch {
			loadError = true;
		}
	}
	$effect(() => {
		void load();
		return app.onEvent('home.', () => void load());
	});

	// What is coming up for each, from the records extension; the list stands without it.
	let upcoming = $state<Awaited<ReturnType<typeof loadUpcoming>>>([]);
	async function loadDue() {
		if (!app.can('records.view')) return;
		upcoming = await loadUpcoming().catch(() => []);
	}
	$effect(() => {
		void loadDue();
		return app.onEvent('records.obligation.', () => void loadDue());
	});

	$effect(() => {
		if (!app.can('records.view') || homes.length === 0) {
			status = undefined;
			return;
		}
		const ids = new Set(homes.map((x) => x.id));
		const next = soonestDue(upcoming, ids, todayIn(app.timeZone(), Date.now()));
		status = next
			? app.t('records:status_next', {
					name: homes.find((x) => x.id === next.recordId)?.name ?? '',
					line: app.t(next.due.key, { title: next.due.title, count: next.due.count }),
				})
			: app.t('records:status_none');
	});

	let form = $state<HomeFormValue>(emptyHome());
	let picks = $state<PresetPicks>(freshPicks(HOME_PRESETS));
	let showErrors = $state(false);
	let busy = $state(false);
	let formEl = $state<HTMLFormElement>();
	// What the form held when it opened, to tell whether closing it would lose something.
	let baseline = $state('');
	const dirty = $derived(adding && JSON.stringify([form, picks]) !== baseline);
	const errors = $derived.by(() => {
		if (!showErrors) return {};
		const found = validateHome(form);
		for (const preset of HOME_PRESETS) {
			const pick = picks[preset.id];
			if (pick?.on && !/^\d{4}-\d{2}-\d{2}$/.test(pick.date))
				found[`preset_${preset.id}`] = FIELD_REASON.date;
		}
		return found;
	});

	// A fresh form each time the panel opens.
	$effect(() => {
		if (!adding) return;
		const fresh = emptyHome();
		const freshPick = freshPicks(HOME_PRESETS);
		form = fresh;
		picks = freshPick;
		showErrors = false;
		baseline = JSON.stringify([fresh, freshPick]);
	});

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		showErrors = true;
		const chosen = HOME_PRESETS.filter((p) => picks[p.id]?.on);
		if (Object.keys(validateHome(form)).length || chosen.some((p) => !picks[p.id]?.date)) {
			void focusFirstInvalid(event.currentTarget);
			return;
		}
		busy = true;
		try {
			const { outcome, id } = await addHome({
				...toHomeFields(form),
				obligations: chosen.map((p) => ({
					preset: p.id as HomePresetId,
					title: app.t(p.titleKey),
					dueDate: picks[p.id]?.date ?? '',
					...scheduleFor(picks, p.id),
				})),
			});
			if (outcome === 'drafted') app.sentForApproval();
			else app.toast(t('saved'));
			onclosepanel();
			if (id) openPath(`/home/${id}`);
			else await load();
		} catch {
			app.toast(t('error'));
		} finally {
			busy = false;
		}
	}
	const items = $derived(
		homes.map((h) => {
			const due = nextDue(upcoming, h.id, todayIn(app.timeZone(), Date.now()));
			const none = app.can('records.view')
				? app.t('records:line_none')
				: [t(`tenure_${h.tenure}`), h.address.split('\n')[0]].filter(Boolean).join(' · ');
			return {
				id: h.id,
				href: `/home/${h.id}`,
				title: h.name,
				meta: due ? app.t(due.key, { title: due.title, count: due.count }) : none,
			};
		}),
	);
</script>

<SidePanel
	approval={app.approval('home.addHome')}
	open={adding}
	title={t('home_form_title')}
	closeLabel={t('close')}
	cancelLabel={t('cancel')}
	saveLabel={t('save')}
	saveDisabled={busy}
	onsave={() => formEl?.requestSubmit()}
	{dirty}
	discard={{
		title: t('discard_title'),
		description: t('discard_hint'),
		keep: t('discard_keep'),
		discard: t('discard_confirm'),
	}}
	onclose={onclosepanel}
>
	<form bind:this={formEl} onsubmit={submit} aria-label={t('home_form_title')}>
		<HomeForm bind:value={form} bind:picks {errors} idPrefix="new-home" />
	</form>
</SidePanel>

<div class="grid gap-4">
	{#if loadError}
		<p class="text-attention font-semibold" role="alert">{t('error')}</p>
	{/if}

	<ItemList {items} selected={selectedId}>
		{#snippet lead()}<House />{/snippet}
	</ItemList>
</div>
