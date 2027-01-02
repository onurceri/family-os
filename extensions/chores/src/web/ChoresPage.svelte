<script lang="ts">
	import { describeRecurrence, formatDate, todayIn } from '@famos/time';
	import { Button } from '@famos/ui/button';
	import { useNow } from '@famos/ui/now';
	import {
		AwaitingMark,
		AwaitingRow,
		ConfirmButton,
		removeLabels,
		DetailRows,
		EmptyState,
		focusFirstInvalid,
		Notice,
		Page,
		RepeatScope,
		type RepeatScopeChoice,
		Section,
		Segmented,
		readFirst,
		Row,
		SidePanel,
		ViewOnly,
		openPath,
	} from '@famos/ui/famos';
	import { Bell, ChevronRight, Plus } from '@lucide/svelte';
	import type { Chore, PointsOverview } from '../contract/index.js';
	import ChoreForm from './ChoreForm.svelte';
	import ChoreRow from './ChoreRow.svelte';
	import MyPoints from './MyPoints.svelte';
	import PointsPanel from './PointsPanel.svelte';
	import PointsSection from './PointsSection.svelte';
	import ReminderTimes from './ReminderTimes.svelte';
	import {
		archiveChore,
		createChore,
		loadChores,
		loadPoints,
		markDone,
		type Outcome,
		setAssignees,
		setPoints,
		undoDone,
		updateChore,
	} from './data.js';
	import {
		asksWhichTurns,
		type ChoreFormValue,
		dueLabel,
		doneToast,
		doneToday,
		emptyChore,
		fromChore,
		type Group,
		groupOf,
		pointsOf,
		tickToTakeBack,
		toDetails,
		turnChoices,
		validate,
		waitingDueLabel,
	} from './form.js';
	import { saveChanges } from './save.js';
	import { useChores } from './i18n.js';
	import { hasOpenChore } from './open-chores.js';
	import { formatTimes, mineState, type PreferencesView } from './reminder-times.js';
	import { api } from './api.js';

	/**
	 * The Chores page: what is due today, what is overdue and what is coming, with whose turn it is.
	 * One tap marks a chore done (with an Undo in the toast); the rotation moves the turn on.
	 */
	let { params = {} }: { params?: Record<string, string> } = $props();
	const { app, t } = useChores();
	/** The chore open in the form, from the address (`/chores/:id`). */
	const selectedId = $derived(params.id ?? '');

	const clock = useNow();
	const now = $derived(clock.current);
	const today = $derived(todayIn(app.timeZone(), now));

	let chores = $state<Chore[]>([]);
	let loaded = $state(false);
	let loadError = $state(false);
	// Points and rewards: nothing of them shows while the family does not use them.
	let overview = $state<PointsOverview | null>(null);
	const pointsOn = $derived(overview?.on === true);
	async function loadOverview() {
		try {
			overview = await loadPoints();
		} catch {
			overview = null;
		}
	}
	const openedPoints = $derived(app.query().get('points'));
	const openPoints = (memberId: string | null) =>
		app.setQuery({ points: memberId }, { replace: memberId === null });
	const mineCollects = $derived(
		pointsOn && overview?.collectors.some((c) => c.memberId === (app.me()?.id ?? '')) === true,
	);
	const mayApprove = $derived(app.can('chores.rewards.approve'));
	async function load() {
		void loadOverview();
		try {
			chores = await loadChores();
			loadError = false;
		} catch {
			loadError = true;
		} finally {
			loaded = true;
		}
	}
	$effect(() => {
		void app.offline(); // load again when the connection is back
		void load();
		return app.onEvent('chores.', () => void load());
	});

	// Taps kept on this device while offline: the chore waits, marked, until they are sent.
	const waitingIds = $derived(
		new Set(
			app
				.waiting()
				.filter((w) => w.actionId === 'chores.markDone')
				.map((w) => (w.input as { id: string }).id),
		),
	);
	let waitingBefore = 0;
	$effect(() => {
		const n = app.waiting().length;
		if (n < waitingBefore) void load();
		waitingBefore = n;
	});

	const me = $derived(app.me()?.id ?? null);
	// Whoever holds the right to change chores adds and ticks any; others only suggest.
	const holdsEdit = $derived(app.access('chores.updateChore') === 'apply');
	const mayTick = $derived(app.access('chores.markDone') !== 'no');
	// Opening and adding a chore is also for people who may only suggest: theirs waits for approval.
	const mayAdd = $derived(app.access('chores.createChore') !== 'no');
	const mayEdit = $derived(app.access('chores.updateChore') !== 'no');
	const mayArchive = $derived(app.access('chores.archiveChore') !== 'no');
	const canDo = (c: Chore) =>
		mayTick && (holdsEdit || c.assigneeId === null || c.assigneeId === me);

	// The daily reminder of open chores: when it comes for the family, and whether it reaches the
	// viewer. Its panel is in the address (`?reminder=1`), so Back closes it and links can open it.
	const reminderOpen = $derived(app.query().get('reminder') === '1');
	const setReminderOpen = (on: boolean) =>
		app.setQuery({ reminder: on ? '1' : null }, { replace: !on });
	const mayEditTimes = $derived(app.access('chores.setLeftTodayTimes') === 'apply');
	// A display shows the list only: the reminder is for people, who each switch it on or off.
	const forPerson = $derived(app.me() !== null);
	let reminderTimes = $state<string[] | null>(null);
	let preferences = $state<PreferencesView | null>(null);
	const mine = $derived(mineState(preferences));
	async function loadReminder() {
		if (!forPerson) return;
		const [settings, prefs] = await Promise.all([
			api.GET('/api/v1/chores/settings'),
			// Without the right to receive notifications there is nothing to say about "for you".
			app.can('core.notifications.receive')
				? api.GET('/api/v1/core/notifications/preferences')
				: Promise.resolve(null),
		]);
		reminderTimes = settings.data ? [...settings.data.leftTodayTimes] : null;
		preferences = prefs?.data ?? null;
	}
	$effect(() => {
		void loadReminder();
		// Switched on or off in another tab (the notification settings): read again on return.
		const onfocus = () => void loadReminder();
		window.addEventListener('focus', onfocus);
		return () => window.removeEventListener('focus', onfocus);
	});
	const reminderMeta = $derived.by(() => {
		if (!reminderTimes) return undefined;
		const times = t('reminder_daily_at', {
			times: formatTimes(reminderTimes, app.dateLocale(), app.hourCycle()),
		});
		if (!mine) return times;
		const words = {
			on: t('reminder_mine_on'),
			off: t('reminder_mine_off'),
			'no-channel': t('reminder_mine_no_channel'),
		};
		return `${times} · ${words[mine]}`;
	});

	let onlyMine = $state(false);
	const visible = $derived(
		onlyMine ? chores.filter((c) => c.assigneeId === null || c.assigneeId === me) : chores,
	);
	const groups: Group[] = ['overdue', 'today', 'upcoming', 'done'];
	const ticked = (c: Chore) => doneToday(c, today, app.timeZone());
	// What was ticked today stays under today, after what is still open.
	const inGroup = (g: Group) => {
		const open = visible.filter((c) => !ticked(c) && groupOf(c, today) === g);
		return g === 'today' ? [...open, ...visible.filter(ticked)] : open;
	};
	const countOf = (g: Group, items: Chore[]) =>
		g === 'today' ? `${items.filter(ticked).length} / ${items.length}` : items.length;

	let busy = $state<Record<string, true>>({});
	async function tick(chore: Chore) {
		busy[chore.id] = true;
		try {
			const result = await markDone(app, chore, t('label_done', { title: chore.title }));
			if (result === 'queued') {
				app.toast(t('queued_toast'));
				return;
			}
			if (!result?.completion) {
				await load();
				return;
			}
			const completionId = result.completion.id;
			app.toast(doneToast(chore.title, chore.nextDue, today, t, app.dateLocale()), {
				label: t('undo'),
				run: () => {
					void undoDone(app, completionId, t('label_undo')).then(
						() => load(),
						() => app.toast(t('undo_failed')),
					);
				},
			});
		} catch {
			app.toast(t('error'));
		} finally {
			delete busy[chore.id];
		}
	}

	// The form: adding, or changing one chore.
	let editing = $state<{ id: string | null; original: Chore | null } | null>(null);
	let form = $state<ChoreFormValue>(emptyChore(todayIn('UTC', Date.now())));
	let showErrors = $state(false);
	let saving = $state(false);
	const errors = $derived(showErrors ? validate(form) : {});
	// What the form held when it opened, to tell whether closing it would lose something.
	let baseline = $state('');
	const dirty = $derived(editing !== null && JSON.stringify(form) !== baseline);
	let formEl = $state<HTMLFormElement>();
	// New chores someone asked for that wait for approval: quiet rows until they are decided.
	const waitingNew = $derived(app.awaitedNew(['chores.createChore']));
	// A waiting chore says when it is first due, as a saved one does.
	const dueOf = (startDate: string | undefined) =>
		startDate ? waitingDueLabel(startDate, today, t, app.dateLocale()) : undefined;
	const empty = $derived(loaded && !loadError && chores.length === 0 && waitingNew.length === 0);
	/** Under the title: how far today is, for the whole family, and who is up next. */
	const summary = $derived.by(() => {
		const done = chores.filter(ticked).length;
		const open = chores.filter((c) => !ticked(c) && groupOf(c, today) === 'today');
		if (done + open.length === 0) return undefined;
		const line = t('today_summary', { done, count: done + open.length });
		const next = app.members().find((m) => m.id === open.find((c) => c.assigneeId)?.assigneeId);
		return next ? `${line} ${t('today_next', { name: next.displayName.split(' ')[0] })}` : line;
	});
	const hasAside = $derived(
		(mayApprove && pointsOn && (overview?.collectors.length ?? 0) > 0) ||
			(forPerson && Boolean(reminderMeta)),
	);
	function openNew() {
		const fresh = emptyChore(today);
		form = fresh;
		baseline = JSON.stringify(fresh);
		showErrors = false;
		editing = { id: null, original: null };
	}
	// Opening a chore changes the address; the form follows it.
	function openEdit(chore: Chore) {
		if (mayEdit) openPath(`/chores/${chore.id}`);
	}
	$effect(() => {
		const id = selectedId;
		// Back to the plain list (same mounted page): close the form of the chore that was open.
		if (!id && editing?.id) editing = null;
		if (!id || !loaded || !mayEdit || editing?.id === id) return;
		const chore = chores.find((c) => c.id === id);
		if (!chore) return;
		const loadedForm = fromChore(chore);
		form = loadedForm;
		baseline = JSON.stringify(loadedForm);
		showErrors = false;
		editing = { id, original: chore };
	});
	function closeForm() {
		editing = null;
		if (selectedId) openPath('/chores');
	}
	const report = (outcome: Outcome, message: string) => {
		if (outcome === 'drafted') app.sentForApproval();
		else app.toast(message);
	};

	async function save(event: SubmitEvent) {
		event.preventDefault();
		showErrors = true;
		if (!editing || Object.keys(validate(form)).length) {
			void focusFirstInvalid(event.currentTarget);
			return;
		}
		// A saved repeating chore whose date or days moved asks which turns the change is for.
		if (editing.original && asksWhichTurns(fromChore(editing.original), form)) {
			asking = true;
			return;
		}
		await commit();
	}

	let asking = $state(false);
	const choices = $derived(
		editing?.original ? turnChoices(fromChore(editing.original), form, today) : null,
	);
	const scopeWords = $derived.by(() => {
		const date = (d: string | undefined) => (d ? formatDate(d, app.dateLocale()) : '');
		return {
			title: t('scope_title'),
			only: {
				label: t('scope_only'),
				hint: t('scope_only_hint', { date: date(choices?.onlyDate) }),
			},
			following: {
				label: t('scope_following'),
				hint: t('scope_following_hint', { date: date(choices?.nextDate) }),
			},
			cancel: t('cancel'),
		};
	});
	function pick(choice: RepeatScopeChoice) {
		asking = false;
		void commit(choice);
	}

	async function commit(scope?: RepeatScopeChoice) {
		if (!editing) return;
		saving = true;
		try {
			if (editing.id && editing.original) {
				const outcome = await saveChanges(
					{ updateChore, setAssignees, setPoints },
					editing.original,
					form,
					{ scope, today, pointsOn },
					(chore, typed) => {
						editing = { id: chore.id, original: chore };
						form = typed;
					},
				);
				report(outcome, t('saved'));
			} else {
				const { outcome, id } = await createChore({
					...toDetails(form),
					assigneeIds: form.assigneeIds,
				});
				const earns = pointsOf(form);
				let result = outcome;
				if (pointsOn && id && earns) {
					try {
						result = await setPoints(id, earns);
					} catch {
						// The chore is added: saving the form again would add it twice.
						app.toast(t('error'));
						closeForm();
						await load();
						return;
					}
				}
				report(result, t('saved'));
			}
			closeForm();
			await load();
		} catch {
			app.toast(t('error'));
		} finally {
			saving = false;
		}
	}
	/** The open chore's latest tick of today, when the viewer may take it back. */
	const takeBackable = $derived(
		tickToTakeBack(
			editing?.id ? (chores.find((c) => c.id === editing?.id)?.lastDone ?? null) : null,
			{ memberId: me, mayEdit: app.can('chores.edit') },
			today,
			app.timeZone(),
		),
	);
	const tickedFor = $derived(app.members().find((m) => m.id === takeBackable?.memberId));
	async function takeBack(completionId: string) {
		try {
			await undoDone(app, completionId, t('label_undo'));
			await load();
		} catch {
			app.toast(t('undo_failed'));
		}
	}

	async function archive() {
		if (!editing?.id) return;
		try {
			report(await archiveChore(editing.id), t('archived'));
			closeForm();
			await load();
		} catch {
			app.toast(t('error'));
		}
	}
</script>

{#snippet add()}
	{#if mayAdd && !editing}
		<!-- On a phone the button is the plus alone, its words kept for those who hear the page. -->
		<Button class="max-md:size-11 max-md:p-0" onclick={openNew}
			><Plus class="size-4 max-md:size-5" /><span class="max-md:sr-only"
				>{holdsEdit ? t('add_chore') : t('suggest_chore')}</span
			></Button
		>
	{:else if !mayAdd && !mayTick}
		<ViewOnly />
	{/if}
{/snippet}

{#snippet headActions()}
	{#if !empty}{@render add()}{/if}
{/snippet}

{#snippet filter()}
	<Segmented
		label={t('filter')}
		options={[
			{ value: 'all', label: t('filter_all') },
			{ value: 'mine', label: t('filter_mine') },
		]}
		value={onlyMine ? 'mine' : 'all'}
		onchange={(v) => (onlyMine = v === 'mine')}
	/>
{/snippet}

{#snippet archiveButton()}
	{#if mayArchive}
		<ConfirmButton
			{...removeLabels(
				app,
				'chores.archiveChore',
				{ label: t('archive'), confirmLabel: t('archive_confirm') },
				editing?.id ? { id: editing.id } : undefined,
			)}
			onconfirm={archive}
		/>
	{/if}
{/snippet}

{#snippet tickRow()}
	{#if takeBackable}
		{@const done = takeBackable}
		<div class="border-line mb-4 flex items-center gap-3 border-b pb-4" data-testid="own-tick">
			<p class="text-ink-soft min-w-0 flex-1 text-sm">
				{done.memberId === me || !tickedFor
					? t('own_tick_today')
					: t('tick_for_today', { name: tickedFor.displayName })}
			</p>
			<Button variant="secondary" size="sm" onclick={() => takeBack(done.id)}>{t('undo')}</Button>
		</div>
	{/if}
{/snippet}

{#snippet choreDetails()}
	{@const chore = editing?.original}
	{#if chore}
		<div class="grid gap-5">
			<AwaitingMark id={chore.id} />
			{@render tickRow()}
			<DetailRows
				rows={[
					{ label: t('field_title'), value: chore.title },
					{
						label: t('next_due'),
						value: dueLabel(chore.nextDue, today, t, app.dateLocale()),
					},
					{
						label: t('field_repeat'),
						value: chore.recurrence
							? describeRecurrence(
									chore.recurrence,
									t,
									app.dateLocale(),
									app.weekStart(),
									chore.startDate,
								)
							: t('repeat_none'),
					},
					{
						label: t('field_people'),
						value: chore.assigneeIds.length
							? chore.assigneeIds
									.map((id) => app.members().find((m) => m.id === id)?.displayName ?? '')
									.filter(Boolean)
									.join(' → ')
							: t('anyone'),
					},
					{ label: t('field_notes'), value: chore.notes },
				]}
			/>
		</div>
	{/if}
{/snippet}

{#snippet formCard()}
	{#if editing?.id && app.awaitsApproval(editing.id)}
		<div class="mb-4"><AwaitingMark id={editing.id} /></div>
	{/if}
	{@render tickRow()}
	<form
		bind:this={formEl}
		onsubmit={save}
		class="grid gap-4"
		aria-label={t('form_title')}
		novalidate
	>
		<ChoreForm
			bind:value={form}
			{errors}
			saved={Boolean(editing?.id)}
			idPrefix="chore"
			{pointsOn}
		/>
	</form>
{/snippet}

{#snippet choreList(items: Chore[])}
	<ul class="card-rows">
		{#each items as chore (chore.id)}
			<li class="min-w-0">
				<ChoreRow
					{chore}
					{today}
					canDo={canDo(chore)}
					{mayTick}
					busy={chore.id in busy}
					waiting={waitingIds.has(chore.id)}
					selected={chore.id === selectedId}
					showPoints={pointsOn}
					ondone={() => tick(chore)}
					onopen={mayEdit ? () => openEdit(chore) : undefined}
				/>
			</li>
		{/each}
	</ul>
{/snippet}

<Page
	template="list"
	title={t('title')}
	subtitle={summary}
	actions={headActions}
	filter={chores.length > 0 ? filter : undefined}
>
	{#if empty}
		<EmptyState art="chores" title={t('empty')} hint={mayAdd ? t('empty_hint') : undefined}>
			{#if mayAdd}
				<Button onclick={openNew}
					><Plus class="size-4" />{holdsEdit ? t('add_chore') : t('suggest_chore')}</Button
				>
			{/if}
		</EmptyState>
	{:else}
		<div class="@container">
			<div
				class="grid grid-cols-[minmax(0,1fr)] items-start gap-7 {hasAside
					? '@[52rem]:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)] @[52rem]:gap-8'
					: ''}"
			>
				<div class="grid min-w-0 gap-7">
					{#if overview && pointsOn && mineCollects}
						<MyPoints
							{overview}
							memberId={app.me()?.id ?? ''}
							color={app.me()?.color ?? ''}
							onchanged={() => void loadOverview()}
							onhistory={() => openPoints(app.me()?.id ?? null)}
						/>
					{/if}
					{#if loadError}
						<div class="grid justify-items-start gap-2">
							<Notice tone="alert">{t('load_failed')}</Notice>
							<Button variant="outline" size="sm" onclick={load}>{t('load_retry')}</Button>
						</div>
					{:else if loaded && onlyMine && !hasOpenChore(visible)}
						<p class="text-ink-soft">{t('nothing_mine')}</p>
					{/if}
					{#each groups as group (group)}
						{@const items = inGroup(group)}
						{#if items.length > 0}
							<Section label={t(`group_${group}`)} count={countOf(group, items)}>
								{@render choreList(items)}
							</Section>
						{/if}
					{/each}
					{#if waitingNew.length > 0}
						<Section label={app.t('app:draft_waiting')} count={waitingNew.length}>
							<ul class="grid gap-1.5">
								{#each waitingNew as change, i (change.draftId ?? i)}
									<li class="min-w-0">
										<AwaitingRow
											{change}
											detail={dueOf((change.input as { startDate?: string }).startDate)}
										/>
									</li>
								{/each}
							</ul>
						</Section>
					{/if}
				</div>
				{#if hasAside}
					<div class="grid min-w-0 gap-7">
						{#if overview && pointsOn && mayApprove}
							<PointsSection {overview} onopen={openPoints} />
						{/if}
						{#if forPerson && reminderMeta}
							<Section label={t('reminder_section')}>
								<div class="card-rows">
									<Row
										title={t('reminder_row_title')}
										meta={reminderMeta}
										class="-mx-3"
										onclick={() => setReminderOpen(true)}
										data-testid="chores-reminder"
									>
										{#snippet lead()}<span
												class="bg-tint text-primary grid size-[38px] place-items-center rounded-[11px]"
												><Bell class="size-[18px]" aria-hidden="true" /></span
											>{/snippet}
										{#snippet trail()}<ChevronRight
												class="text-ink-soft size-3.5"
												aria-hidden="true"
											/>{/snippet}
									</Row>
								</div>
							</Section>
						{/if}
					</div>
				{/if}
			</div>
		</div>
	{/if}
</Page>

<!-- Adding or changing a chore opens beside the list (a full-height sheet on a phone). -->
<SidePanel
	open={editing !== null}
	title={t('form_title')}
	onclose={closeForm}
	closeLabel={t('close')}
	cancelLabel={t('cancel')}
	saveLabel={t('save')}
	saveDisabled={saving}
	onsave={() => formEl?.requestSubmit()}
	approval={app.approval(editing?.id ? 'chores.updateChore' : 'chores.createChore')}
	danger={editing?.id ? archiveButton : undefined}
	readFirst={editing?.id
		? readFirst(app, 'chores.updateChore', choreDetails, { key: editing.id })
		: undefined}
	{dirty}
	discard={{
		title: t('discard_title'),
		description: t('discard_hint'),
		keep: t('discard_keep'),
		discard: t('discard_confirm'),
	}}
>
	{@render formCard()}
</SidePanel>

{#if overview && pointsOn}
	<PointsPanel
		memberId={openedPoints}
		{overview}
		onclose={() => openPoints(null)}
		onchanged={() => void loadOverview()}
	/>
{/if}

{#if forPerson}
	<ReminderTimes
		open={reminderOpen}
		onclose={() => setReminderOpen(false)}
		savedTimes={reminderTimes}
		mayEdit={mayEditTimes}
		{mine}
		onsaved={(times) => (reminderTimes = times)}
	/>
{/if}

<RepeatScope open={asking} words={scopeWords} onpick={pick} onclose={() => (asking = false)} />

<style>
	/* One lit card, its lines parted by a hairline that stops short of the edges. */
	.card-rows {
		background: var(--surface);
		border: 1px solid var(--line);
		border-radius: var(--r-card);
		box-shadow: var(--shadow-lit);
		padding: 0 14px;
		min-width: 0;
	}
	.card-rows > li + li {
		border-top: 1px solid var(--line);
	}
</style>
