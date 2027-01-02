<script lang="ts">
	import { daysBetween, formatDate, todayIn } from '@famos/time';
	import { Button } from '@famos/ui/button';
	import {
		Card,
		Chip,
		ConfirmButton,
		removeLabels,
		EmptyLine,
		DetailRows,
		focusFirstInvalid,
		LitCard,
		Row,
		readFirst,
		Section,
		SidePanel,
	} from '@famos/ui/famos';
	import { Input } from '@famos/ui/input';
	import { useNow } from '@famos/ui/now';
	import { Check, Clock, Plus, Repeat } from '@lucide/svelte';
	import type { HistoryEntry, Obligation, ObligationPreset } from '../contract/index.js';
	import {
		addObligation,
		completeObligation,
		loadHistory,
		loadObligations,
		type Outcome,
		removeObligation,
		undoCompletion,
		updateObligation,
	} from './data.js';
	import {
		emptyObligation,
		fromObligation,
		fromPreset,
		type ObligationFormValue,
		toFields,
		validate,
	} from './form.js';
	import { useRecords } from './i18n.js';
	import ObligationForm from './ObligationForm.svelte';
	import { dueLabel, dueStatus, howFar, shortDate, stillMatters } from './status.js';

	/**
	 * "What needs doing" on a record's page: duties that come back, with their due
	 * status, a quick way to mark them done, their history, and a short row of presets the domain
	 * suggests ("Usually also"). Adding and changing happen in the side panel or the phone sheet.
	 */
	let {
		recordId,
		recordKind,
		recordName,
		recordUrl,
		audience,
		presets = [],
	}: {
		recordId: string;
		recordKind: string;
		recordName: string;
		recordUrl?: string;
		audience?: string;
		presets?: readonly ObligationPreset[];
	} = $props();

	const { app, t } = useRecords();
	const clock = useNow();
	const now = $derived(clock.current);
	const today = $derived(todayIn(app.timeZone(), now));

	let openList = $state<Obligation[]>([]);
	let done = $state<Obligation[]>([]);
	// A date that only passed (a warranty ended) needs nothing more: it sits with the finished ones.
	const open = $derived(openList.filter((o) => stillMatters(o, today)));
	const finished = $derived([...openList.filter((o) => !stillMatters(o, today)), ...done]);
	// The nearest duty within a month (or late) is lit above the list; the list has the others.
	const lit = $derived(
		open.find((o) => !o.lapses && daysBetween(today, o.dueDate) <= 30) ?? undefined,
	);
	const rest = $derived(open.filter((o) => o.id !== lit?.id));
	let loaded = $state(false);
	let loadError = $state(false);
	async function load() {
		try {
			const [current, archived] = await Promise.all([
				loadObligations(recordId),
				loadObligations(recordId, 'archived'),
			]);
			openList = current;
			// Archived with the record is not "done".
			done = archived.filter((o) => o.lastDoneOn !== null);
			loadError = false;
		} catch {
			loadError = true;
		} finally {
			loaded = true;
		}
	}
	$effect(() => {
		void recordId;
		void load();
		return app.onEvent('records.obligation.', () => void load());
	});

	// Also for people who may only suggest a change: theirs waits for approval.
	const mayAdd = $derived(app.access('records.addObligation') !== 'no');
	const mayEdit = $derived(app.access('records.updateObligation') !== 'no');
	const mayComplete = $derived(app.access('records.completeObligation') !== 'no');
	const mayRemove = $derived(app.access('records.removeObligation') !== 'no');
	const report = (outcome: Outcome, message: string) => {
		if (outcome === 'drafted') app.sentForApproval();
		else app.toast(message);
	};

	// The note written when a finished duty was marked done, read once the list is opened.
	let finishedOpen = $state(false);
	let doneNotes = $state<Record<string, string>>({});
	$effect(() => {
		if (!finishedOpen) return;
		for (const o of finished) {
			if (!o.lastDoneOn) continue;
			loadHistory(o.id)
				.then((h) => (doneNotes[o.id] = h[0]?.note ?? ''))
				.catch(() => app.toast(t('error')));
		}
	});

	// Marking done: asks for an optional note first.
	let completing = $state<string | null>(null);
	let note = $state('');
	async function complete(o: Obligation) {
		try {
			const { outcome, undo } = await completeObligation(o, note.trim() || null);
			if (undo)
				app.toast(t('done_saved'), {
					label: app.t('app:draft_undo'),
					run: () => void takeBack(undo),
				});
			else report(outcome, t('done_saved'));
			if (editingId === o.id) close();
			completing = null;
			note = '';
			await load();
		} catch {
			app.toast(t('error'));
		}
	}

	async function takeBack(input: Parameters<typeof undoCompletion>[0]) {
		try {
			if ((await undoCompletion(input)) === 'drafted') app.sentForApproval();
			await load();
		} catch {
			app.toast(t('error'));
		}
	}

	// The add / edit panel.
	let editingId = $state<string | 'new' | null>(null);
	let form = $state<ObligationFormValue | null>(null);
	let baseline = $state('');
	let showErrors = $state(false);
	let busy = $state(false);
	let formEl = $state<HTMLFormElement>();
	let history = $state<HistoryEntry[] | null>(null);
	const errors = $derived(form && showErrors ? validate(form) : {});
	const dirty = $derived(form !== null && JSON.stringify(form) !== baseline);
	const usedKinds = $derived(new Set(open.map((o) => o.kind)));
	const suggestions = $derived(presets.filter((p) => !usedKinds.has(p.id)));

	function openWith(next: ObligationFormValue, id: string | 'new') {
		form = next;
		baseline = JSON.stringify(next);
		editingId = id;
		showErrors = false;
		history = null;
	}
	function openNew(preset?: ObligationPreset) {
		openWith(preset ? fromPreset(preset, app.t(preset.titleKey)) : emptyObligation(), 'new');
	}
	function openEdit(o: Obligation) {
		openWith(fromObligation(o), o.id);
		loadHistory(o.id)
			.then((h) => {
				if (editingId === o.id) history = h;
			})
			.catch(() => app.toast(t('error')));
	}
	function close() {
		editingId = null;
		form = null;
		history = null;
	}
	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (!form || !editingId) return;
		showErrors = true;
		if (Object.keys(validate(form)).length) {
			void focusFirstInvalid(event.currentTarget);
			return;
		}
		busy = true;
		try {
			const fields = toFields(form);
			const outcome =
				editingId === 'new'
					? await addObligation(
							{
								recordId,
								recordKind,
								recordName,
								...(recordUrl && { recordUrl }),
							},
							{ ...fields, ...(audience && { audience }) },
						)
					: await updateObligation(editingId, fields);
			report(outcome, t('saved'));
			close();
			await load();
		} catch {
			app.toast(t('error'));
		} finally {
			busy = false;
		}
	}
	async function remove(id: string) {
		try {
			report(await removeObligation(id), t('removed'));
			close();
			await load();
		} catch {
			app.toast(t('error'));
		}
	}

	const editingObligation = $derived(
		editingId && editingId !== 'new'
			? [...openList, ...done].find((o) => o.id === editingId)
			: undefined,
	);
	const formTitle = $derived(editingId === 'new' ? t('form_title_new') : t('form_title_edit'));
	function toggleDone(id: string) {
		completing = completing === id ? null : id;
		note = '';
	}
	const statusLabel = (o: Obligation) => t(`status_${dueStatus(o, today)}`);
	const everyLabel = (o: Obligation) =>
		o.every?.months
			? t('every_months', { count: o.every.months })
			: o.every?.years
				? t('every_years', { count: o.every.years })
				: '';
	const dateOf = (d: string) =>
		formatDate(d, app.dateLocale(), { day: 'numeric', month: 'short', year: 'numeric' });
</script>

{#snippet obligationDetails()}
	{#if editingObligation}
		{@const o = editingObligation}
		{@const assignee = app.members().find((m) => m.id === o.assigneeId)}
		<DetailRows
			rows={[
				{ label: t('field_title'), value: o.title },
				{ label: t('field_due_date'), value: dateOf(o.dueDate) },
				{ label: t('field_repeat'), value: everyLabel(o) },
				{ label: t('field_assignee'), value: assignee?.displayName ?? t('anyone') },
				{ label: t('field_notes'), value: o.notes },
			]}
		/>
	{/if}
{/snippet}

<SidePanel
	approval={app.approval(
		editingId === 'new' ? 'records.addObligation' : 'records.updateObligation',
	)}
	open={editingId !== null}
	readFirst={editingObligation
		? readFirst(app, 'records.updateObligation', obligationDetails, { key: editingObligation.id })
		: undefined}
	title={formTitle}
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
	onclose={close}
>
	{#if form && editingId}
		{@const editing = editingId}
		{#if editing !== 'new' && editingObligation && !editingObligation.lapses && mayComplete}
			{@const o = editingObligation}
			<div class="mb-5 grid gap-2">
				{#if completing === o.id}
					{@render doneForm(o)}
				{:else}
					<Button variant="secondary" class="justify-self-start" onclick={() => toggleDone(o.id)}
						><Check class="size-4" aria-hidden="true" />{t('mark_done')}</Button
					>
				{/if}
			</div>
		{/if}
		<form bind:this={formEl} onsubmit={submit} class="grid gap-6" aria-label={formTitle}>
			<ObligationForm bind:value={form} {errors} idPrefix="obl-{recordId}" />
		</form>
		{#if editing !== 'new'}
			<div class="mt-6 grid gap-2">
				<h3 class="text-ink-soft text-[0.8125rem] font-bold">{t('history')}</h3>
				{#if history === null}
					<p class="text-ink-soft text-sm">&hellip;</p>
				{:else if history.length === 0}
					<p class="text-ink-soft text-sm">{t('history_empty')}</p>
				{:else}
					<ul class="grid gap-1 text-sm">
						{#each history as h (h.id)}
							<li>
								<span class="font-semibold">{dateOf(h.doneOn)}</span>
								{#if h.note}<span class="text-ink-soft"> · {h.note}</span>{/if}
							</li>
						{/each}
					</ul>
				{/if}
			</div>
		{/if}
	{/if}
	{#snippet danger()}
		{#if editingId && editingId !== 'new' && mayRemove}
			{@const id = editingId}
			<ConfirmButton
				{...removeLabels(
					app,
					'records.removeObligation',
					{ label: t('remove'), confirmLabel: t('remove_confirm') },
					{ id },
				)}
				onconfirm={() => remove(id)}
			/>
		{/if}
	{/snippet}
</SidePanel>

{#snippet doneForm(o: Obligation)}
	<form
		class="flex flex-wrap items-center gap-2"
		onsubmit={(e) => {
			e.preventDefault();
			void complete(o);
		}}
	>
		<label for="note-{o.id}" class="sr-only">{t('done_note')}</label>
		<Input
			id="note-{o.id}"
			bind:value={note}
			maxlength={500}
			placeholder={t('done_note_placeholder')}
			autocomplete="off"
			class="min-w-0 flex-1"
		/>
		<Button type="submit" size="sm">{t('done_confirm')}</Button>
	</form>
{/snippet}

{#snippet addAction()}
	{#if mayAdd}
		<Button variant="ghost" size="sm" onclick={() => openNew()}
			><Plus class="size-[15px]" aria-hidden="true" />{t('add')}</Button
		>
	{/if}
{/snippet}

{#snippet chips()}
	<span class="sr-only">{open.length > 0 ? t('usually_also') : t('suggestions')}</span>
	{#each suggestions as preset (preset.id)}
		<Chip variant="preset" onclick={() => openNew(preset)}>
			{#snippet lead()}<Plus class="size-3.5" aria-hidden="true" />{/snippet}
			{app.t(preset.titleKey)}
		</Chip>
	{/each}
{/snippet}

{#if lit}
	{@const o = lit}
	{@const days = daysBetween(today, o.dueDate)}
	<div class="grid gap-2">
		<LitCard
			figure={days === 0 ? undefined : String(Math.abs(days))}
			unit={days === 0
				? t('lit_today')
				: days < 0
					? t('lit_late', { count: -days })
					: t('lit_days', { count: days })}
			title={o.title}
			when={shortDate(o.dueDate, today, app.dateLocale(), true)}
			onclick={mayEdit ? () => openEdit(o) : undefined}
			actionLabel={mayComplete ? t('mark_done') : undefined}
			onaction={mayComplete ? () => toggleDone(o.id) : undefined}
			expanded={completing === o.id}
		/>
		{#if completing === o.id}{@render doneForm(o)}{/if}
	</div>
{/if}

<Section
	label={t('needs_title')}
	count={rest.length > 0 ? rest.length : undefined}
	actions={addAction}
>
	{#if loadError}
		<p class="text-attention font-semibold" role="alert">{t('error')}</p>
	{:else if loaded && open.length === 0}
		<EmptyLine text={t('needs_empty')}>
			{#snippet icon()}<Check class="text-now" />{/snippet}
			{#if mayAdd}
				<button
					type="button"
					class="text-info min-h-9 font-semibold underline underline-offset-4"
					onclick={() => openNew()}>{t('needs_add_first')}</button
				>
			{/if}
		</EmptyLine>
	{/if}

	{#if rest.length > 0}
		<Card rows role="list">
			{#each rest as o (o.id)}
				{@const status = dueStatus(o, today)}
				{@const days = daysBetween(today, o.dueDate)}
				{@const assignee = app.members().find((m) => m.id === o.assigneeId)}
				<div role="listitem">
					<Row
						title={o.title}
						meta={[
							shortDate(o.dueDate, today, app.dateLocale()),
							everyLabel(o),
							// A repeating duty moves on when done: the row says it was, and when.
							o.lastDoneOn &&
								t('last_done', { date: shortDate(o.lastDoneOn, today, app.dateLocale()) }),
							assignee?.displayName,
							o.notes,
						]
							.filter(Boolean)
							.join(' · ')}
						onclick={mayEdit ? () => openEdit(o) : undefined}
					>
						{#snippet lead()}
							<span class="bg-tint text-primary grid size-[38px] place-items-center rounded-[11px]"
								>{#if o.every}<Repeat class="size-5" aria-hidden="true" />{:else}<Clock
										class="size-5"
										aria-hidden="true"
									/>{/if}</span
							>
						{/snippet}
						{#snippet trail()}
							<span class="sr-only">{statusLabel(o)}: </span>
							<span
								class="text-[0.9375rem] font-semibold"
								class:text-attention={status === 'overdue'}
							>
								{status === 'overdue'
									? t('status_overdue')
									: days === 0
										? t('due_today')
										: days === 1
											? t('due_tomorrow')
											: howFar(days, app.dateLocale())}
							</span>
						{/snippet}
					</Row>
				</div>
			{/each}
		</Card>
	{/if}

	{#if loaded && mayAdd && suggestions.length > 0}
		<div class="flex flex-wrap items-center gap-2">{@render chips()}</div>
	{/if}

	{#if finished.length > 0}
		<details class="text-sm" bind:open={finishedOpen}>
			<summary class="text-ink-soft min-h-9 cursor-pointer font-semibold"
				>{t('finished', { count: finished.length })}</summary
			>
			<ul class="mt-2 grid gap-1">
				{#each finished as o (o.id)}
					<li class="text-ink-soft">
						<span class="text-ink font-semibold">{o.title}</span>
						{#if o.lastDoneOn}
							· {dateOf(o.lastDoneOn)}{:else if o.lapses}
							· {dueLabel(o, today, t, app.dateLocale())}{/if}
						{#if doneNotes[o.id]}<span class="block break-words">{doneNotes[o.id]}</span>{/if}
					</li>
				{/each}
			</ul>
		</details>
	{/if}
</Section>
