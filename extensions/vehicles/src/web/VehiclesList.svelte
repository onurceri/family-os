<script lang="ts">
	import { nextDue, scheduleOfPick, soonestDue } from '@famos/ext-records/contract';
	import { todayIn } from '@famos/time';
	import {
		AwaitingRow,
		Card,
		FIELD_REASON,
		focusFirstInvalid,
		ItemList,
		SidePanel,
		openPath,
	} from '@famos/ui/famos';
	import { Car } from '@lucide/svelte';
	import { VEHICLE_PRESETS, type PresetId, type Vehicle } from '../contract/index.js';
	import { addVehicle, loadUpcoming, loadVehicles } from './data.js';
	import {
		emptyVehicle,
		freshPicks,
		type PresetPicks,
		toValues,
		validate,
		type VehicleFormValue,
	} from './form.js';
	import { useVehicles } from './i18n.js';
	import VehicleForm from './VehicleForm.svelte';

	/** The Vehicles page: the household's vehicles, and a form to add one with its usual duties. */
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
		/** The page's "Add vehicle" opens the form (in a side panel, or a sheet on phones). */
		adding?: boolean;
		/** The name the form starts with (a starter on the empty page). */
		startWith?: string;
		onclosepanel: () => void;
		/** Loaded and no vehicles: the page shows its empty state. */
		empty?: boolean;
		/** Where the first one opens (the page opens it on wide windows). */
		first?: string | undefined;
		/** The page's first line: what is coming up next. */
		status?: string | undefined;
	} = $props();
	const { app, t } = useVehicles();

	let vehicles = $state<Vehicle[]>([]);
	let loadError = $state(false);
	async function load() {
		try {
			vehicles = await loadVehicles();

			first = vehicles[0] ? `/vehicles/${vehicles[0].id}` : undefined;
			loadError = false;
			loaded = true;
		} catch {
			loadError = true;
		}
	}
	$effect(() => {
		void load();
		return app.onEvent('vehicles.', () => void load());
	});

	// A vehicle someone asked to add keeps its place while it waits for approval.
	const waitingNew = $derived(app.awaitedNew(['vehicles.addVehicle']));
	let loaded = $state(false);
	$effect(() => {
		if (loaded) empty = vehicles.length === 0 && waitingNew.length === 0;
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
		if (!app.can('records.view') || vehicles.length === 0) {
			status = undefined;
			return;
		}
		const ids = new Set(vehicles.map((x) => x.id));
		const next = soonestDue(upcoming, ids, todayIn(app.timeZone(), Date.now()));
		status = next
			? app.t('records:status_next', {
					name: vehicles.find((x) => x.id === next.recordId)?.name ?? '',
					line: app.t(next.due.key, { title: next.due.title, count: next.due.count }),
				})
			: app.t('records:status_none');
	});

	let form = $state<VehicleFormValue>(emptyVehicle());
	let picks = $state<PresetPicks>(freshPicks());
	let showErrors = $state(false);
	let busy = $state(false);
	let formEl = $state<HTMLFormElement>();
	// What the form held when it opened, to tell whether closing it would lose something.
	let baseline = $state('');
	const dirty = $derived(adding && JSON.stringify([form, picks]) !== baseline);
	const errors = $derived.by(() => {
		if (!showErrors) return {};
		const found = validate(form);
		for (const preset of VEHICLE_PRESETS) {
			const pick = picks[preset.id];
			if (pick.on && !/^\d{4}-\d{2}-\d{2}$/.test(pick.date))
				found[`preset_${preset.id}`] = FIELD_REASON.date;
		}
		return found;
	});

	// A fresh form each time the panel opens.
	$effect(() => {
		if (!adding) return;
		const fresh = { ...emptyVehicle(), name: startWith ?? '' };
		const freshPick = freshPicks();
		form = fresh;
		picks = freshPick;
		showErrors = false;
		baseline = JSON.stringify([fresh, freshPick]);
	});

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		showErrors = true;
		const found = validate(form);
		const chosen = VEHICLE_PRESETS.filter((p) => picks[p.id].on);
		if (Object.keys(found).length || chosen.some((p) => !picks[p.id].date)) {
			void focusFirstInvalid(event.currentTarget);
			return;
		}
		busy = true;
		try {
			const { outcome, id } = await addVehicle({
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
			if (id) openPath(`/vehicles/${id}`);
			else await load();
		} catch {
			app.toast(t('error'));
		} finally {
			busy = false;
		}
	}

	const summary = (v: Vehicle) =>
		[v.plate, [v.make, v.model].filter(Boolean).join(' '), v.year].filter(Boolean).join(' · ');
	const items = $derived(
		vehicles.map((v) => {
			const due = nextDue(upcoming, v.id, todayIn(app.timeZone(), Date.now()));
			// With a duty coming, the plate is enough to tell the vehicle; else everything we know.
			const line = due
				? [v.plate, app.t(due.key, { title: due.title, count: due.count })].filter(Boolean)
				: [summary(v)].filter(Boolean);
			return {
				id: v.id,
				href: `/vehicles/${v.id}`,
				title: v.name,
				meta: line.join(' · ') || (app.can('records.view') ? app.t('records:line_none') : ''),
			};
		}),
	);
</script>

<SidePanel
	approval={app.approval('vehicles.addVehicle')}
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
		<VehicleForm bind:value={form} bind:picks {errors} idPrefix="new-vehicle" />
	</form>
</SidePanel>

<div class="grid gap-4">
	{#if loadError}
		<p class="text-attention font-semibold" role="alert">{t('error')}</p>
	{/if}

	{#if waitingNew.length}
		<Card rows role="list">
			{#each waitingNew as change, i (change.draftId ?? i)}
				{@const input = change.input as { name?: string; plate?: string }}
				<div role="listitem">
					<AwaitingRow {change} title={input.name} detail={input.plate} />
				</div>
			{/each}
		</Card>
	{/if}

	<ItemList {items} selected={selectedId}>
		{#snippet lead()}<Car />{/snippet}
	</ItemList>
</div>
