<script lang="ts">
	import { nextDue, scheduleOfPick, soonestDue } from '@famos/ext-records/contract';
	import { todayIn } from '@famos/time';
	import { FIELD_REASON, focusFirstInvalid, ItemList, SidePanel, openPath } from '@famos/ui/famos';
	import { PawPrint } from '@lucide/svelte';
	import { type Pet, type PresetId, presetsFor, type Species } from '../contract/index.js';
	import { addPet, loadPets, loadUpcoming } from './data.js';
	import {
		emptyPet,
		freshPicks,
		type PetFormValue,
		type PresetPicks,
		toValues,
		validate,
	} from './form.js';
	import { usePets } from './i18n.js';
	import PetForm from './PetForm.svelte';

	/** The Pets page: the household's pets, and a form to add one with its usual duties. */
	let {
		selectedId = '',
		adding = false,
		startWith,
		onclosepanel,
		empty = $bindable(false),
		first = $bindable(),
		status = $bindable(),
	}: {
		selectedId?: string;
		/** The page's add button opens the form (in a side panel, or a sheet on phones). */
		adding?: boolean;
		/** The kind the form starts with (a starter on the empty page). */
		startWith?: Species;
		onclosepanel: () => void;
		/** Loaded and nothing there: the page shows its empty state. */
		empty?: boolean;
		/** Where the first one opens (the page opens it on wide windows). */
		first?: string | undefined;
		/** The page's first line: what is coming up next. */
		status?: string | undefined;
	} = $props();
	const { app, t } = usePets();

	let pets = $state<Pet[]>([]);
	let loadError = $state(false);
	async function load() {
		try {
			const loadedItems = await loadPets();
			pets = loadedItems;
			empty = loadedItems.length === 0;
			first = loadedItems[0] ? `/pets/${loadedItems[0].id}` : undefined;
			loadError = false;
		} catch {
			loadError = true;
		}
	}
	$effect(() => {
		void load();
		return app.onEvent('pets.', () => void load());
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
		if (!app.can('records.view') || pets.length === 0) {
			status = undefined;
			return;
		}
		const ids = new Set(pets.map((x) => x.id));
		const next = soonestDue(upcoming, ids, todayIn(app.timeZone(), Date.now()));
		status = next
			? app.t('records:status_next', {
					name: pets.find((x) => x.id === next.recordId)?.name ?? '',
					line: app.t(next.due.key, { title: next.due.title, count: next.due.count }),
				})
			: app.t('records:status_none');
	});

	let form = $state<PetFormValue>(emptyPet());
	let picks = $state<PresetPicks>(freshPicks());
	let showErrors = $state(false);
	let busy = $state(false);
	let formEl = $state<HTMLFormElement>();
	// What the form held when it opened, to tell whether closing it would lose something.
	let baseline = $state('');
	const dirty = $derived(adding && JSON.stringify([form, picks]) !== baseline);
	// Only the duties suggested for the chosen species count.
	const chosen = $derived(presetsFor(form.species).filter((p) => picks[p.id].on));
	const errors = $derived.by(() => {
		if (!showErrors) return {};
		const found = validate(form);
		for (const preset of chosen) {
			if (!/^\d{4}-\d{2}-\d{2}$/.test(picks[preset.id].date))
				found[`preset_${preset.id}`] = FIELD_REASON.date;
		}
		return found;
	});

	// A fresh form each time the panel opens.
	$effect(() => {
		if (!adding) return;
		const fresh = { ...emptyPet(), ...(startWith && { species: startWith }) };
		const freshPick = freshPicks();
		form = fresh;
		picks = freshPick;
		showErrors = false;
		baseline = JSON.stringify([fresh, freshPick]);
	});

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		showErrors = true;
		if (Object.keys(errors).length || Object.keys(validate(form)).length) {
			void focusFirstInvalid(event.currentTarget);
			return;
		}
		if (chosen.some((p) => !picks[p.id].date)) return;
		busy = true;
		try {
			const { outcome, id } = await addPet({
				...toValues(form),
				obligations: chosen.map((p) => ({
					preset: p.id as PresetId,
					title: app.t(p.titleKey),
					dueDate: picks[p.id].date,
					...scheduleOfPick(picks[p.id]),
				})),
			});
			if (outcome === 'drafted') app.sentForApproval();
			else app.toast(t('saved'));
			onclosepanel();
			if (id) openPath(`/pets/${id}`);
			else await load();
		} catch {
			app.toast(t('error'));
		} finally {
			busy = false;
		}
	}

	const summary = (p: Pet) => [t(`species_${p.species}`), p.breed].filter(Boolean).join(' · ');
	const items = $derived(
		pets.map((p) => {
			const due = nextDue(upcoming, p.id, todayIn(app.timeZone(), Date.now()));
			return {
				id: p.id,
				href: `/pets/${p.id}`,
				title: p.name,
				meta: due
					? `${t(`species_${p.species}`)} · ${app.t(due.key, { title: due.title, count: due.count })}`
					: summary(p),
			};
		}),
	);
</script>

<SidePanel
	approval={app.approval('pets.addPet')}
	open={adding}
	title={t('form_title')}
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
	<form bind:this={formEl} onsubmit={submit} aria-label={t('form_title')}>
		<PetForm bind:value={form} bind:picks {errors} idPrefix="new-pet" />
	</form>
</SidePanel>

<div class="grid gap-4">
	{#if loadError}
		<p class="text-attention font-semibold" role="alert">{t('error')}</p>
	{/if}

	<ItemList {items} selected={selectedId}>
		{#snippet lead()}<PawPrint />{/snippet}
	</ItemList>
</div>
