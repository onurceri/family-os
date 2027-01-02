<script lang="ts">
	import { addDays, formatDate, todayIn, weekOf, zoned } from '@famos/time';
	import { Button } from '@famos/ui/button';
	import { latestOnly } from '@famos/ui/latest-only';
	import {
		Avatar,
		awaitingMarkText,
		awaitingRowText,
		ConfirmButton,
		EmptyState,
		focusFirstInvalid,
		Page,
		PageHeader,
		RepeatScope,
		type RepeatScopeChoice,
		removeLabels,
		Segmented,
		SidePanel,
		ViewOnly,
		Timeline,
	} from '@famos/ui/famos';
	import { ChevronLeft, ChevronRight, Plus, Settings2 } from '@lucide/svelte';
	import type { TimelineItem } from '@famos/ui/slots';
	import { useNow } from '@famos/ui/now';
	import { MediaQuery } from 'svelte/reactivity';
	import type { EventDetail, Occurrence, Tag } from '../contract/index.js';
	import {
		countedDays,
		countOn,
		filterBoard,
		monthGrid,
		monthLabel,
		rangeLabel,
		sameMonth,
		shiftMonth,
	} from './board.js';
	import { eventLink, occurrenceFor } from './deep-link.js';
	import EventDetailView from './EventDetailView.svelte';
	import ShareEvent from './ShareEvent.svelte';
	import MonthBoard from './MonthBoard.svelte';
	import WeekBoard from './WeekBoard.svelte';
	import {
		createEvent,
		deleteEvent,
		loadEvent,
		loadRange,
		loadStatus,
		loadTags,
		type Outcome,
		onDay,
		replaceEvent,
		restoreEvent,
	} from './data.js';
	import EventForm from './EventForm.svelte';
	import LoadFailed from './LoadFailed.svelte';
	import ExternalDetail from './ExternalDetail.svelte';
	import {
		asksWhichDates,
		atOccurrence,
		dateChoices,
		emptyForm,
		type EventFormValue,
		formFrom,
		fromThisDateForm,
		inputFrom,
		onDate,
		onlyThisDateForm,
		replaceFrom,
		validate,
	} from './form.js';
	import { useCalendar } from './i18n.js';
	import TagChip from './TagChip.svelte';
	import { toTimelineItem } from './timeline.js';
	import { filterByTags, loadTagFilter, pruneSelection, saveTagFilter } from './tags.js';
	import { isWaiting, NEW_EVENT_ACTION, waitingDetail, waitingOccurrences } from './waiting.js';

	const { app, t } = useCalendar();
	const tz = $derived(app.timeZone());

	const clock = useNow(30_000);
	const now = $derived(clock.current);

	const today = $derived(todayIn(tz, now));
	let selected = $state<string | null>(null);
	const day = $derived(selected ?? today);
	const settingsLinkLabel = $derived(app.can('calendar.edit') ? t('nav_calendars') : t('nav_feed'));
	const week = $derived(weekOf(day, app.weekStart()));

	// Tablets and up (768 px): an hour grid for the day or the week (1024 px and up), a month grid,
	// details in the side panel. Below 768 px: the phone's week strip and agenda.
	const tablet = new MediaQuery('min-width: 768px');
	const desktop = new MediaQuery('min-width: 1024px');
	let view = $state<'day' | 'week' | 'month'>('week');
	// Seven columns need 1024 px; narrower windows get the day.
	const shown = $derived(view === 'week' && !desktop.current ? 'day' : view);
	const grid = $derived(monthGrid(day, app.weekStart()));
	const boardMonth = $derived(shown === 'month');
	const boardDays = $derived(shown === 'day' ? [day] : week);
	// The phone's month toggle: a month grid with up to three titles a day; a tap picks the day,
	// whose agenda follows.
	let phoneMonth = $state(false);
	let memberFilter = $state<string[]>([]);
	let hiddenSources = $state<string[]>([]);
	// A family event opened for reading in the panel (Edit turns it into the form).
	let detail = $state<{ occurrence: Occurrence; event: EventDetail } | null>(null);

	let occurrences = $state<Occurrence[]>([]);
	let loadError = $state(false);
	// The range the occurrences were loaded for, so the grid knows when they are its own.
	let loadedRange = $state('');

	// Tag filter: remembered on this device. No selection shows everything.
	let tags = $state<Tag[]>([]);
	let tagFilter = $state<string[]>(loadTagFilter());
	// New events that wait for approval (the signed-in member's own, and those they may decide)
	// are drawn as ghosts among the saved ones, on the day they would be.
	const waitingNew = $derived(waitingOccurrences(app.awaitedNew([NEW_EVENT_ACTION]), tz));
	const visible = $derived(filterByTags([...occurrences, ...waitingNew], tagFilter));

	function toggleTag(name: string) {
		tagFilter = tagFilter.includes(name)
			? tagFilter.filter((n) => n !== name)
			: [...tagFilter, name];
		saveTagFilter(tagFilter);
	}

	async function refreshTags() {
		try {
			tags = await loadTags();
			const kept = pruneSelection(tagFilter, tags);
			if (kept.length !== tagFilter.length) {
				tagFilter = kept;
				saveTagFilter(kept);
			}
		} catch {
			// The filter simply stays as it was.
		}
	}

	let familyEmpty = $state(false);
	/** Nothing was ever added or followed, and nothing waits: the page says how to begin. */
	const noEvents = $derived(familyEmpty && !loadError && waitingNew.length === 0);

	const rangeReads = latestOnly();
	async function load(from: string, to: string) {
		const current = rangeReads.begin();
		try {
			const loaded = await loadRange(from, to);
			// Only a range with nothing in it asks whether the whole calendar is empty.
			const empty = loaded.length === 0 && (await loadStatus()).empty;
			if (!current()) return;
			occurrences = loaded;
			familyEmpty = empty;
			loadedRange = `${from}:${to}`;
			loadError = false;
		} catch {
			if (current()) loadError = true;
		}
	}

	/** The days the shown view needs. */
	const range = $derived(
		(tablet.current ? boardMonth : phoneMonth)
			? [grid[0] as string, grid[41] as string]
			: tablet.current && shown === 'day'
				? [day, day]
				: [week[0] as string, week[6] as string],
	);
	const reload = () => void load(range[0] as string, range[1] as string);
	$effect(() => {
		const [from = '', to = ''] = range;
		void app.offline(); // load again when the connection is back
		void load(from, to);
		void refreshTags();
		return app.onEvent('calendar.', () => {
			void load(from, to);
			void refreshTags();
		});
	});

	const ready = $derived(
		loadedRange ===
			(boardMonth
				? `${grid[0]}:${grid[41]}`
				: shown === 'day'
					? `${day}:${day}`
					: `${week[0]}:${week[6]}`),
	);
	// An address that names an event (`?event=…&on=…`, from an answer card) shows its day and opens
	// its details once that day is loaded. The address is cleaned afterwards, so Back leaves the
	// page and a reload does not open it again.
	const link = $derived(eventLink(app.query()));
	let handledLink = '';
	$effect(() => {
		if (!link) return;
		const key = `${link.eventId}:${link.on}`;
		if (key === handledLink) return;
		if (link.on && link.on !== day) {
			selected = link.on;
			return;
		}
		// The loaded range (a week on a phone, whatever the board shows on a tablet) holds the day.
		const [from = '', to = ''] = loadedRange.split(':');
		if (day < from || day > to) return;
		handledLink = key;
		const found = occurrenceFor(occurrences, link, (o, date) => onDay(o, date, tz));
		app.setQuery({ event: null, on: null }, { replace: true });
		if (found) void openOnBoard(found);
	});
	const toggleMember = (id: string) =>
		(memberFilter = memberFilter.includes(id)
			? memberFilter.filter((m) => m !== id)
			: [...memberFilter, id]);
	const boardItems = $derived(filterBoard(visible, memberFilter, hiddenSources));
	const dayItems = $derived(boardItems.filter((o) => onDay(o, day, tz)));
	/** Under the title: how much this week holds (the month, in the month view), while loaded. */
	const countLine = $derived.by(() => {
		const month = tablet.current ? boardMonth : phoneMonth;
		const days = countedDays(month, day, today, app.weekStart());
		const [from = '', to = ''] = loadedRange.split(':');
		if (!from || from > (days[0] as string) || to < (days.at(-1) as string)) return '';
		const count = countOn(boardItems, days, tz);
		if (count === 0) return '';
		return month
			? t('month_count', {
					count,
					month: formatDate(day, app.dateLocale(), { month: 'long' }),
				})
			: t('week_count', { count });
	});
	const dotsFor = (date: string) => {
		const colors = boardItems
			.filter((o) => onDay(o, date, tz))
			.flatMap((o) =>
				o.source
					? [o.source.color]
					: (o.memberIds.length ? o.memberIds : ['all']).map(
							(id) => app.members().find((m) => m.id === id)?.color ?? 'var(--ink-soft)',
						),
			);
		return [...new Set(colors)].slice(0, 4);
	};
	const colorOf = (o: Occurrence) =>
		o.source?.color ??
		app.members().find((m) => m.id === o.memberIds[0])?.color ??
		'var(--ink-soft)';
	// The phone month's cell: at most three titles (12 px, so they read), all-day ones first, then
	// by time.
	const MONTH_TITLES = 3;
	const titlesFor = (date: string) =>
		boardItems
			.filter((o) => onDay(o, date, tz))
			.sort((a, b) => Number(b.allDay) - Number(a.allDay) || (a.start ?? 0) - (b.start ?? 0));

	// What the viewer may do with events: a control they may not use is not drawn, and an event they
	// may not change opens as details only. Suggesting counts as being able to: it waits for approval.
	const mayAdd = $derived(app.access('calendar.createEvent') !== 'no');
	const mayEdit = $derived(app.access('calendar.updateEvent') !== 'no');
	const mayDelete = $derived(app.access('calendar.deleteEvent') !== 'no');
	// Whose event it is can decide whether removing it waits for approval.
	const removal = (label: string, confirmLabel: string) =>
		removeLabels(
			app,
			'calendar.deleteEvent',
			{ label, confirmLabel },
			editing?.mode === 'edit' ? { id: editing.occurrence.eventId } : undefined,
		);

	// Editor: a new event, or an existing one opened from one of its occurrences.
	type Editing = { mode: 'new' } | { mode: 'edit'; occurrence: Occurrence };
	let editing = $state<Editing | null>(null);
	// A subscription's event: shown read-only, never in the form.
	let viewing = $state<Occurrence | null>(null);
	let formEl = $state<HTMLFormElement | null>(null);

	let form = $state<EventFormValue | null>(null);
	// A repeating event opened from one of its dates: the form as it opened (on that date), and the
	// event's own first day, which an unchanged date goes back to when the whole series is saved.
	let saved = $state<{ form: EventFormValue; seriesDate: string; key: string } | null>(null);
	// The event's version as the form opened, so a save never overwrites someone else's change.
	let openedVersion: number | undefined;
	const dayOf = (o: Occurrence) =>
		o.allDay
			? (o.startDate as string)
			: zoned(o.start as number, tz)
					.toPlainDate()
					.toString();
	function formAt(event: EventDetail, occurrence: Occurrence): EventFormValue {
		const opened = occurrence.recurring
			? atOccurrence(formFrom(event), dayOf(occurrence))
			: formFrom(event);
		saved = occurrence.recurring
			? { form: { ...opened }, seriesDate: event.date, key: occurrence.key }
			: null;
		openedVersion = event.version;
		return opened;
	}
	// What the form held when it opened, to tell whether closing it would lose something.
	let baseline = $state('');
	const dirty = $derived(Boolean(editing && form) && JSON.stringify(form) !== baseline);
	const arm = () => (baseline = JSON.stringify(form));
	let showErrors = $state(false);
	let busy = $state(false);
	let saveError = $state<string | null>(null);
	const errors = $derived(form && showErrors ? validate(form) : {});

	function openNew() {
		if (!mayAdd) return;
		viewing = null;
		detail = null;
		form = emptyForm(day, zoned(Date.now(), tz));
		arm();
		editing = { mode: 'new' };
		showErrors = false;
		saveError = null;
	}

	async function openEdit(occurrence: Occurrence) {
		if (isWaiting(occurrence)) return void openOnBoard(occurrence);
		if (!occurrence.editable) {
			close();
			viewing = occurrence;
			return;
		}
		// Someone whose change would wait for approval reads first, and suggests from there.
		if (!mayEdit || app.access('calendar.updateEvent') === 'suggest') {
			await openOnBoard(occurrence);
			return;
		}
		viewing = null;
		try {
			const detail = await loadEvent(occurrence.eventId);
			form = formAt(detail, occurrence);
			arm();
			editing = { mode: 'edit', occurrence };
			showErrors = false;
			saveError = null;
		} catch {
			app.toast(t('error'));
		}
	}

	function close() {
		editing = null;
		form = null;
		saved = null;
		openedVersion = undefined;
		viewing = null;
		detail = null;
	}

	/** Wide board: an event opens in the panel, as details first and the form on Edit. */
	async function openOnBoard(occurrence: Occurrence) {
		close();
		// A suggestion that waits is read as it was asked for; it is decided in Quick add.
		if (isWaiting(occurrence)) {
			detail = { occurrence, event: waitingDetail(occurrence) };
			return;
		}
		if (!occurrence.editable) {
			viewing = occurrence;
			return;
		}
		try {
			detail = { occurrence, event: await loadEvent(occurrence.eventId) };
		} catch {
			app.toast(t('error'));
		}
	}

	function editDetail() {
		if (!detail || !mayEdit) return;
		form = formAt(detail.event, detail.occurrence);
		arm();
		editing = { mode: 'edit', occurrence: detail.occurrence };
		detail = null;
		showErrors = false;
		saveError = null;
	}

	/** Wide board: empty space (or "+") in a day adds an event on that day. */
	function addOn(date: string, time?: string) {
		if (!mayAdd) return;
		close();
		form = emptyForm(date, zoned(Date.now(), tz));
		if (time) {
			const hour = Number(time.slice(0, 2));
			form.startTime = time;
			form.endTime = hour < 23 ? `${String(hour + 1).padStart(2, '0')}${time.slice(2)}` : '';
		}
		arm();
		editing = { mode: 'new' };
		showErrors = false;
		saveError = null;
	}

	function shift(direction: -1 | 1) {
		selected = boardMonth
			? shiftMonth(day, direction)
			: addDays(day, (shown === 'day' ? 1 : 7) * direction);
	}

	/** The subscribed calendars that have events in view, for their (dashed) filter chips. */
	const sources = $derived([
		...new Map(
			occurrences.flatMap((o) => (o.source ? [[o.source.id, o.source] as const] : [])),
		).values(),
	]);
	const rangeTitle = $derived(
		boardMonth
			? monthLabel(day, app.dateLocale())
			: shown === 'day'
				? formatDate(day, app.dateLocale(), {
						weekday: 'long',
						day: 'numeric',
						month: 'long',
						year: 'numeric',
					})
				: rangeLabel(week[0] as string, week[6] as string, app.dateLocale()),
	);
	const panelTitle = $derived(
		viewing
			? viewing.title
			: detail
				? detail.occurrence.title
				: editing?.mode === 'new'
					? t('add')
					: ((form?.title || t('title')) as string),
	);

	function report(outcome: Outcome, done: 'saved' | 'deleted') {
		if (outcome === 'drafted') app.sentForApproval();
		else app.toast(t(done));
		close();
	}

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (!form || !editing) return;
		showErrors = true;
		if (Object.keys(validate(form)).length) {
			void focusFirstInvalid(event.currentTarget);
			return;
		}
		// A saved repeating event whose date or days moved asks which dates the change is for.
		if (editing.mode === 'edit' && saved && asksWhichDates(saved.form, form)) {
			asking = true;
			return;
		}
		await commit();
	}

	let asking = $state(false);
	const choices = $derived(saved && form ? dateChoices(saved.form, form, today) : null);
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
		if (!form || !editing) return;
		busy = true;
		saveError = null;
		try {
			const id = editing.mode === 'edit' ? editing.occurrence.eventId : undefined;
			let sent = form;
			if (scope && saved)
				sent =
					scope === 'this'
						? onlyThisDateForm(saved.form, form, today)
						: fromThisDateForm(saved.form, form, today);
			// An unchanged date saves the whole series: its own first day, not the date it was opened on.
			else if (saved && form.date === saved.form.date) sent = onDate(form, saved.seriesDate);
			const date = sent.date;
			report(
				await (id
					? replaceEvent(
							id,
							replaceFrom(sent),
							scope && saved ? { occurrence: saved.key, scope } : undefined,
							sent.repeat === 'custom',
							openedVersion,
						)
					: createEvent(inputFrom(sent))),
				'saved',
			);
			selected = date;
		} catch (error) {
			saveError = app.failureText(error, t('error'));
		} finally {
			busy = false;
		}
	}

	async function remove(onlyThis: boolean) {
		const target = editing?.mode === 'edit' ? editing.occurrence : detail?.occurrence;
		if (!target) return;
		const { eventId, key } = target;
		const only = onlyThis ? key : undefined;
		try {
			const outcome = await deleteEvent(eventId, only);
			if (outcome === 'drafted' || app.access('calendar.restoreEvent') !== 'apply') {
				report(outcome, 'deleted');
				return;
			}
			app.toast(t('deleted'), {
				label: t('undo'),
				run: () => void restoreEvent(eventId, only).catch(() => app.toast(t('undo_failed'))),
			});
			close();
		} catch {
			app.toast(t('error'));
		}
	}

	/** ← → move by a week (a day in the day view, a month in the month view), `t` returns to today. */
	function keys(e: KeyboardEvent) {
		if (!tablet.current || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
		if (
			(e.target as HTMLElement | null)?.closest(
				'input, textarea, select, [contenteditable], [role=dialog]',
			)
		)
			return;
		if (document.querySelector('[role="dialog"], [role="menu"]')) return;
		if (e.key === 'ArrowLeft') shift(-1);
		else if (e.key === 'ArrowRight') shift(1);
		else if (e.key === 't') selected = null;
	}

	const agendaLabels = $derived({
		allDay: t('all_day'),
		anytime: t('agenda_anytime'),
		evening: t('agenda_evening'),
		first: t('agenda_first'),
		until: (minutes: number) =>
			minutes < 90
				? t('agenda_in_minutes', { count: minutes })
				: t('agenda_in_hours', { count: Math.round(minutes / 60) }),
	});
	const agenda = $derived(
		dayItems.map((o): TimelineItem => {
			const item = toTimelineItem(o, day, app);
			const mark = isWaiting(o)
				? awaitingRowText(app, o.waiting).meta
				: (() => {
						const change = app.awaitedChange(o.eventId);
						return change ? awaitingMarkText(app, change) : null;
					})();
			const subtitle = mark ? [mark, item.subtitle].filter(Boolean).join(' · ') : item.subtitle;
			return { ...item, ...(subtitle && { subtitle }), onselect: () => void openEdit(o) };
		}),
	);
	const phoneTitle = $derived(monthLabel(day, app.dateLocale()));

	const short = (date: string) => formatDate(date, app.dateLocale(), { weekday: 'short' });
	const weekTitle = $derived(
		`${formatDate(week[0] as string, app.dateLocale(), { day: 'numeric', month: 'short' })} – ${formatDate(week[6] as string, app.dateLocale(), { day: 'numeric', month: 'short', year: 'numeric' })}`,
	);
</script>

{#snippet eventForm()}
	{#if form && editing}
		<form
			bind:this={formEl}
			id="event-form"
			onsubmit={submit}
			class="grid gap-5"
			aria-label={editing.mode === 'new' ? t('add') : form.title || t('title')}
			novalidate
		>
			<EventForm bind:value={form} {errors} saved={editing.mode === 'edit'} />
			{#if editing.mode === 'edit' && editing.occurrence.recurring}
				<p class="text-ink-soft text-sm">{t('edit_series_hint')}</p>
			{/if}
			{#if saveError}<p class="text-attention text-sm font-semibold" role="alert">
					{saveError}
				</p>{/if}
		</form>
	{/if}
{/snippet}

{#snippet eventDanger()}
	{#if editing?.mode === 'edit' && !tablet.current}
		<!-- On phones an event opens straight in its form, so sharing it starts here. -->
		<span class="me-auto"><ShareEvent occurrence={editing.occurrence} /></span>
	{/if}
	{#if editing?.mode === 'edit' && mayDelete}
		{#if editing.occurrence.recurring}
			<ConfirmButton
				{...removal(t('delete_one'), t('delete_one_confirm'))}
				onconfirm={() => remove(true)}
			/>
			<ConfirmButton
				{...removal(t('delete_series'), t('delete_series_confirm'))}
				onconfirm={() => remove(false)}
			/>
		{:else}
			<ConfirmButton
				{...removal(t('delete'), t('delete_confirm'))}
				onconfirm={() => remove(false)}
			/>
		{/if}
	{/if}
{/snippet}

{#snippet tagFilterRow()}
	{#if tags.length}
		<div class="flex flex-wrap items-center gap-2" role="group" aria-label={t('tag_filter')}>
			<button
				type="button"
				aria-pressed={tagFilter.length === 0}
				onclick={() => {
					tagFilter = [];
					saveTagFilter([]);
				}}
				class="min-h-9 rounded-full px-3 text-sm font-bold {tagFilter.length === 0
					? 'bg-surface text-ink shadow-lit'
					: 'bg-idle text-ink-soft'}">{t('tag_all')}</button
			>
			{#each tags as tag (tag.name)}
				{@const on = tagFilter.includes(tag.name)}
				<button
					type="button"
					aria-pressed={on}
					onclick={() => toggleTag(tag.name)}
					class="min-h-9 rounded-full px-3 {on ? 'bg-surface text-ink shadow-lit' : 'bg-idle'}"
				>
					<TagChip name={tag.name} color={tag.color} />
				</button>
			{/each}
		</div>
	{/if}
{/snippet}

{#snippet emptyCalendar()}
	<EmptyState art="calendar" title={t('empty_title')} hint={mayAdd ? t('nothing_hint') : undefined}>
		{#if mayAdd}
			<Button onclick={openNew}><Plus class="size-4" />{t('add')}</Button>
		{/if}
	</EmptyState>
{/snippet}

<svelte:window onkeydown={keys} />

{#snippet phoneView()}
	<Segmented
		label={t('view')}
		options={[
			{ value: 'week', label: t('view_week') },
			{ value: 'month', label: t('view_month') },
		]}
		value={phoneMonth ? 'month' : 'week'}
		onchange={(v) => (phoneMonth = v === 'month')}
	/>
{/snippet}

<Page template="calendar">
	{#if tablet.current}
		<!-- The side panel is fixed on the right (from 1024 px); the board keeps clear of it. The page is
	exactly as tall as the window, so the board fills it. -->
		<div
			class="h-shell-fill flex min-h-[34rem] flex-col {viewing || detail || (editing && form)
				? 'lg:pe-[23.5rem] xl:pe-[27rem]'
				: ''}"
		>
			<!-- Two fixed rows, so a longer date range never moves the controls or the grid. -->
			<header class="mb-4 flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2">
				<!-- The title shares its row with the controls: never above 28 px, so Wall's larger page
			size keeps the row whole at 1440 px. -->
				<h1 class="type-page me-1 text-[length:min(var(--ramp-page,1.5rem),1.75rem)] xl:me-2">
					{t('title')}
				</h1>
				<div class="ms-auto flex items-center gap-x-3">
					{#if noEvents}
						<Button
							size="icon-lg"
							variant="ghost"
							href={app.can('calendar.edit') ? '/settings/calendars' : '/settings/calendar-feed'}
							aria-label={settingsLinkLabel}
							title={settingsLinkLabel}
						>
							<Settings2 />
						</Button>
					{:else}
						<div class="bg-idle flex rounded-xl p-1" role="group" aria-label={t('view')}>
							{#each ['day', 'week', 'month'] as const as mode (mode)}
								{#if mode !== 'week' || desktop.current}
									<button
										type="button"
										aria-pressed={shown === mode}
										onclick={() => (view = mode)}
										class="min-h-9 rounded-lg px-3.5 text-sm font-bold {shown === mode
											? 'bg-surface text-ink shadow-lit'
											: 'text-ink-soft'}">{t(`view_${mode}`)}</button
									>
								{/if}
							{/each}
						</div>
					{/if}
					{#if !mayAdd}
						<ViewOnly />
					{:else if !noEvents}
						<Button size="lg" onclick={() => addOn(day)}><Plus class="size-4" />{t('add')}</Button>
					{/if}
				</div>
				{#if !noEvents}
					<div class="flex basis-full flex-wrap items-center gap-x-3 gap-y-2">
						<div class="flex items-center">
							<Button
								variant="ghost"
								size="icon-lg"
								aria-label={boardMonth
									? t('previous_month')
									: shown === 'day'
										? t('previous_day')
										: t('previous_week')}
								onclick={() => shift(-1)}><ChevronLeft /></Button
							>
							<Button
								variant="ghost"
								size="icon-lg"
								aria-label={boardMonth
									? t('next_month')
									: shown === 'day'
										? t('next_day')
										: t('next_week')}
								onclick={() => shift(1)}><ChevronRight /></Button
							>
						</div>
						<p
							class="type-dateline whitespace-nowrap tabular-nums xl:min-w-[18rem]"
							data-testid="board-range"
						>
							{rangeTitle}
						</p>
						<Button variant="secondary" size="lg" onclick={() => (selected = null)}
							>{t('today')}</Button
						>
						<!-- A line of their own until there is room beside the longest date. -->
						<div class="ms-auto flex basis-full items-center justify-end gap-x-3 xl:basis-auto">
							{#if app.members().length > 1}
								<div class="flex items-center gap-1.5" role="group" aria-label={t('member_filter')}>
									{#each app.members() as member (member.id)}
										{@const on = memberFilter.includes(member.id)}
										<button
											type="button"
											aria-pressed={on}
											aria-label={member.displayName}
											title={member.displayName}
											onclick={() => toggleMember(member.id)}
											class="focus-visible:ring-ring grid size-9 place-items-center rounded-full outline-none focus-visible:ring-2 {on
												? 'ring-ink ring-offset-wall ring-2 ring-offset-2'
												: memberFilter.length
													? 'opacity-55'
													: ''}"
										>
											<Avatar
												name={member.displayName}
												color={member.color}
												photo={member.photoUrl}
												size={36}
											/>
										</button>
									{/each}
								</div>
							{/if}
							<Button
								size="icon-lg"
								variant="ghost"
								href={app.can('calendar.edit') ? '/settings/calendars' : '/settings/calendar-feed'}
								aria-label={settingsLinkLabel}
								title={settingsLinkLabel}
							>
								<Settings2 />
							</Button>
						</div>
					</div>
				{/if}
				{#if countLine && !noEvents}
					<p class="text-ink-soft -mt-1 basis-full text-sm" data-testid="week-count">{countLine}</p>
				{/if}
			</header>

			{#if !noEvents && (sources.length || tags.length)}
				<div class="mb-3 flex shrink-0 flex-wrap items-center gap-x-6 gap-y-2">
					{#if sources.length}
						<div
							class="flex flex-wrap items-center gap-2"
							role="group"
							aria-label={t('member_filter')}
						>
							{#each sources as source (source.id)}
								{@const on = !hiddenSources.includes(source.id)}
								<button
									type="button"
									aria-pressed={on}
									onclick={() =>
										(hiddenSources = on
											? [...hiddenSources, source.id]
											: hiddenSources.filter((id) => id !== source.id))}
									class="flex min-h-9 items-center gap-2 rounded-full border-2 border-dashed px-3 text-sm font-bold {on
										? 'text-ink'
										: 'text-ink-soft opacity-60'}"
									style:border-color={source.color}
								>
									<span
										class="size-2.5 rounded-full"
										style:background-color={source.color}
										aria-hidden="true"
									></span>{source.name}
								</button>
							{/each}
						</div>
					{/if}
					{@render tagFilterRow()}
				</div>
			{/if}

			{#if loadError}
				<div class="mb-3 shrink-0">
					<LoadFailed onretry={reload} message={t('load_events_failed')} />
				</div>
			{/if}
			<div class="min-h-0 flex-1">
				{#if noEvents}
					{@render emptyCalendar()}
				{:else if boardMonth}
					<MonthBoard
						{grid}
						focus={day}
						items={boardItems}
						{now}
						{today}
						onopen={openOnBoard}
						onday={(date) => {
							selected = date;
							view = 'day';
						}}
					/>
				{:else}
					<WeekBoard
						days={boardDays}
						items={boardItems}
						{now}
						{today}
						{ready}
						onopen={openOnBoard}
						onadd={mayAdd ? addOn : undefined}
						onday={(date) => {
							selected = date;
							view = 'day';
						}}
					/>
				{/if}
			</div>
		</div>
	{:else}
		<PageHeader
			title={t('title')}
			subtitle={noEvents ? undefined : [phoneTitle, countLine].filter(Boolean).join(' · ')}
			filter={noEvents ? undefined : phoneView}
		>
			{#snippet actions()}
				{#if !mayAdd}
					<ViewOnly />
				{/if}
				<Button
					size="icon-lg"
					variant="ghost"
					href={app.can('calendar.edit') ? '/settings/calendars' : '/settings/calendar-feed'}
					aria-label={settingsLinkLabel}
				>
					<Settings2 />
				</Button>
				{#if mayAdd && !noEvents}
					<Button size="icon-lg" aria-label={t('add')} onclick={openNew}>
						<Plus />
					</Button>
				{/if}
			{/snippet}
		</PageHeader>

		<div class="grid gap-6">
			{#if noEvents}
				{@render emptyCalendar()}
			{:else}
				<section class="grid gap-4" aria-label={formatDate(day, app.dateLocale())}>
					{#if app.members().length > 1}
						<div
							class="flex flex-wrap items-center gap-1"
							role="group"
							aria-label={t('member_filter')}
						>
							{#each app.members() as member (member.id)}
								{@const on = memberFilter.includes(member.id)}
								<button
									type="button"
									aria-pressed={on}
									aria-label={member.displayName}
									onclick={() => toggleMember(member.id)}
									class="group grid size-11 place-items-center rounded-full outline-none {memberFilter.length &&
									!on
										? 'opacity-55'
										: ''}"
								>
									<span
										class="group-focus-visible:ring-ring grid size-9 place-items-center rounded-full group-focus-visible:ring-2 {on
											? 'ring-ink ring-offset-wall ring-2 ring-offset-2'
											: ''}"
									>
										<Avatar
											name={member.displayName}
											color={member.color}
											photo={member.photoUrl}
											size={36}
										/>
									</span>
								</button>
							{/each}
						</div>
					{/if}
					<div class="flex items-center">
						<Button
							variant="ghost"
							size="icon-lg"
							class="w-[44px]"
							aria-label={phoneMonth ? t('previous_month') : t('previous_week')}
							onclick={() => (selected = phoneMonth ? shiftMonth(day, -1) : addDays(day, -7))}
							><ChevronLeft /></Button
						>
						{#if phoneMonth}
							<p class="flex-1 text-center font-bold">{monthLabel(day, app.dateLocale())}</p>
						{:else}
							<ol class="grid flex-1 grid-cols-7 gap-0.5">
								{#each week as date (date)}
									{@const isSelected = date === day}
									{@const isToday = date === today}
									<li>
										<button
											type="button"
											onclick={() => (selected = date)}
											aria-current={isToday ? 'date' : undefined}
											aria-pressed={isSelected}
											class="grid min-h-16 w-full justify-items-center gap-0.5 rounded-lg py-2 transition-colors {isSelected
												? 'bg-surface text-ink shadow-lit'
												: 'text-ink-soft hover:bg-idle'}"
										>
											<small class="text-[0.7rem] font-semibold">{short(date)}</small>
											<b
												class="type-day grid size-8 place-items-center rounded-full {isToday
													? 'bg-now text-on-color'
													: ''}">{Number(date.slice(8))}</b
											>
											<span class="flex h-1.5 gap-0.5" aria-hidden="true">
												{#each dotsFor(date) as color (color)}<span
														class="size-1.5 rounded-full"
														style:background-color={color}
													></span>{/each}
											</span>
										</button>
									</li>
								{/each}
							</ol>
						{/if}
						<Button
							variant="ghost"
							size="icon-lg"
							class="w-[44px]"
							aria-label={phoneMonth ? t('next_month') : t('next_week')}
							onclick={() => (selected = phoneMonth ? shiftMonth(day, 1) : addDays(day, 7))}
							><ChevronRight /></Button
						>
					</div>

					{#if phoneMonth}
						<div class="grid gap-1" data-testid="phone-month">
							<div class="text-ink-soft grid grid-cols-7 text-center text-[0.8125rem] font-bold">
								{#each grid.slice(0, 7) as date (date)}<span>{short(date)}</span>{/each}
							</div>
							<ol class="grid grid-cols-7 gap-1">
								{#each grid as date (date)}
									{@const isToday = date === today}
									{@const events = titlesFor(date)}
									<li>
										<button
											type="button"
											onclick={() => (selected = date)}
											aria-label={formatDate(date, app.dateLocale())}
											aria-pressed={date === day}
											class="grid min-h-24 w-full min-w-0 content-start justify-items-center gap-0.5 rounded-lg py-1 {sameMonth(
												date,
												day,
											)
												? ''
												: 'opacity-45'} {date === day ? 'bg-surface shadow-lit' : ''}"
										>
											<b
												class="grid size-7 place-items-center rounded-full text-sm tabular-nums {isToday
													? 'bg-now text-on-color'
													: ''}">{Number(date.slice(8))}</b
											>
											{#each events.slice(0, MONTH_TITLES) as o (`${o.eventId}:${o.key}`)}
												<span
													class="w-full truncate border-s-2 ps-0.5 text-start text-xs leading-tight"
													style:border-color={colorOf(o)}>{o.title}</span
												>
											{/each}
											{#if events.length > MONTH_TITLES}
												<span class="text-ink-soft text-xs font-bold"
													>+{events.length - MONTH_TITLES}</span
												>
											{/if}
										</button>
									</li>
								{/each}
							</ol>
						</div>
					{/if}

					<!-- The picked day's agenda: below the week strip, and below the month grid. -->
					{@render tagFilterRow()}

					<div class="flex items-center gap-3">
						<h2 class="type-dateline">{formatDate(day, app.dateLocale())}</h2>
						{#if day !== today}
							<Button variant="secondary" size="sm" onclick={() => (selected = null)}
								>{t('back_to_today')}</Button
							>
						{/if}
					</div>

					{#if loadError}
						<LoadFailed onretry={reload} message={t('load_events_failed')} />
					{:else if agenda.length === 0}
						<EmptyState
							art="calendar"
							title={tagFilter.length || memberFilter.length ? t('nothing_filtered') : t('nothing')}
							hint={tagFilter.length || memberFilter.length || !mayAdd
								? undefined
								: t('nothing_hint')}
						/>
					{:else}
						<Timeline items={agenda} {now} showNow={day === today} labels={agendaLabels} />
					{/if}
				</section>
			{/if}

			{#if viewing}
				<ExternalDetail occurrence={viewing} onclose={close} />
			{/if}
		</div>
	{/if}

	<!-- The event panel: beside the board from 1024 px, a sheet (Cancel, title, Save) below. -->
	<SidePanel
		open={tablet.current
			? Boolean(viewing || detail || (editing && form))
			: Boolean(detail || (editing && form))}
		title={panelTitle}
		onclose={close}
		closeLabel={t('close')}
		cancelLabel={t('cancel')}
		saveLabel={editing && form ? t('save') : undefined}
		saveDisabled={busy}
		onsave={editing && form ? () => formEl?.requestSubmit() : undefined}
		approval={editing && form
			? app.approval(editing.mode === 'new' ? 'calendar.createEvent' : 'calendar.updateEvent')
			: undefined}
		danger={editing?.mode === 'edit' && form && (mayDelete || !tablet.current)
			? eventDanger
			: undefined}
		{dirty}
		discard={{
			title: t('discard_title'),
			description: t('discard_hint'),
			keep: t('discard_keep'),
			discard: t('discard_confirm'),
		}}
	>
		{#if viewing}
			<ExternalDetail occurrence={viewing} onclose={close} bare />
		{:else if detail}
			<EventDetailView
				occurrence={detail.occurrence}
				event={detail.event}
				{tags}
				onedit={editDetail}
				ondelete={remove}
				mayEdit={mayEdit && !isWaiting(detail.occurrence)}
				mayDelete={mayDelete && !isWaiting(detail.occurrence)}
			/>
		{:else}
			{@render eventForm()}
		{/if}
	</SidePanel>
	<RepeatScope open={asking} words={scopeWords} onpick={pick} onclose={() => (asking = false)} />
</Page>
