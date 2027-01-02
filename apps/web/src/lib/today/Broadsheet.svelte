<script lang="ts">
	import {
		ChoreRings,
		colorVars,
		Clock,
		DateLine,
		FamilyList,
		formatClock,
		MemberDay,
		NextUpHero,
		type NextUpMode,
		PhotoTile,
		QuietLine,
		Segmented,
		TodayBlock,
		TodayBlockMenu,
		TodayRow,
		TodaySection,
	} from '@famos/ui/famos';
	import { LayoutDashboard, X } from '@lucide/svelte';
	import Slot from '@famos/ui/slot';
	import { groupOf } from '@famos/ui/timeline';
	import type { TimelineItem } from '@famos/ui/slots';
	import type { Snippet } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import FirstSteps from '#lib/FirstSteps.svelte';
	import { t } from '#lib/i18n.svelte.js';
	import SearchBox from '#lib/SearchBox.svelte';
	import { Arrange } from './arrange.svelte.js';
	import ArrangeGrip from './ArrangeGrip.svelte';
	import ArrangeList from './ArrangeList.svelte';
	import OpenDay from './OpenDay.svelte';
	import { blockOfCard } from './blocks.js';
	import { byTightness, type CompositionProps, type FitDrop, endedFirst } from './display-fit.js';
	import { keepColumns, resolveColumns } from './layout.js';
	import { masonry } from './masonry.js';
	import { still } from './still.js';
	import type { Card } from './today-data.svelte.js';
	import { sayMove, unitName } from './unit-name.js';
	import { blockCards, broadsheetUnits, movableUnits, phoneOrder } from './units.js';

	/**
	 * Broadsheet: Today in three voices on three
	 * columns. From 1280 px `280px 1fr 300px`: the atmosphere (the clock, the date, the weather,
	 * the photo, then everyone's status and the chores as rings: how is everyone, at a glance),
	 * the day (the next thing on the accent, the rest of the day as a column per person, the
	 * board, what is ahead) and what needs doing (Needs you, shopping as a number, the tasks, the
	 * kitchen). From 1024 px the atmosphere is a band on top, everyone's status and the chores
	 * join the right column and the tasks the day; below 1024 px one column, in the order of `--o`, with the day by person
	 * stacked.
	 *
	 * Purely presentational: everything comes from `TodayData`, which also says when the page has
	 * settled. Until then only the head (clock, date, sentence) shows; the rest is mounted but
	 * hidden so the cards can load and report, and the page composes once. The columns are
	 * CSS, so a card is mounted once at every width. Only three blocks change column, at 1280 px:
	 * the status list and the rings (plain components) and the tasks (a card, which keeps its
	 * last report while it moves).
	 *
	 * Where each thing stands is the style's own (`units.ts`) until someone arranges it: then the
	 * columns, and the phone's order, are theirs. While arranging (`edit`) every unit has a grip
	 * and a ✕, its content is inert, and below 1024 px a list takes the page's place.
	 *
	 * In family mode (a display) there is no person: no sentence, no Needs you, no toggle, no
	 * search and no links; `status` (the display's pills) takes the bell's place in the head. With
	 * names off the day is one column of everything.
	 *
	 * A display fits one screen (`fit`): fewer cards per person first (the ones that have ended
	 * leave first), then the photo and the weather's hours, the extras (shopping, the kitchen, the
	 * next days) and the chores, and only last everyone's status (who is home). Its widgets sit
	 * under the day; from 1280 px, when the day's column runs out of room (`shift`), under the
	 * family's column instead. On a tablet held upright (640 to 1023 px) a display keeps the
	 * columns per person and pairs the smaller blocks.
	 */
	let { data, status, fit, edit, band }: CompositionProps = $props();

	const wide = new MediaQuery('(min-width: 1024px)', false);
	const upright = new MediaQuery('(min-width: 640px)', false);
	/**
	 * Three columns (from 1280 px). Everyone's status and the chore rings are glanceable, like the
	 * clock and the weather, so they sit under the weather; the tasks are what needs doing, so
	 * they join Needs you and shopping on the right. Then no column ends far above the others. On
	 * two columns (the atmosphere a band on top) and on a phone they keep their places.
	 */
	const three = new MediaQuery('(min-width: 1280px)', false);
	const threeCols = $derived(three.current);
	/** The day as a column per person: wide screens, and a display from 640 px. */
	const columns = $derived(wide.current || (data.familyMode && upright.current));
	/** Shown once settled and, on a display, once it has been fitted to the screen. */
	const shown = $derived(data.settled && !fit?.hold);
	$effect(() => {
		if (data.settled) fit?.ready();
	});
	const gone = (what: FitDrop) => fit?.drop.has(what) ?? false;
	// The clock's width in em (the display face at 600: a digit ≈ 0.47, the colon ≈ 0.28, each
	// letter of a small day period ≈ 0.17 plus its gap), so its column can cap its size.
	const clockEm = $derived.by(() => {
		const text = formatClock(data.now, data.format);
		const digits = text.replace(/\D/g, '').length;
		const letters = text.replace(/[^\p{L}]/gu, '').length;
		return digits * 0.47 + 0.28 + (letters > 0 ? 0.1 + letters * 0.17 : 0);
	});
	/** Cards per person column (3 is MemberDay's own), and in the one column for everyone. */
	const perPerson = $derived(byTightness(fit, [3, 3, 2, 1]));
	const perAnyone = $derived(byTightness(fit, [9, 6, 4, 3]));
	const dayOf = (items: readonly TimelineItem[], max: number) =>
		fit ? endedFirst(items, max, data.now) : items;
	const app = $derived(data.app);
	const words = $derived(data.words);
	const rowSize = $derived(wide.current ? ('half' as const) : ('wide' as const));
	/** Where things are shared with the family (Quick add), if this viewer may. */
	const share = $derived(app.share());

	const dayTitle = $derived(
		data.evening
			? t('home_tomorrow_title', { weekday: data.tomorrowWeekday })
			: data.hero
				? words.restOfDay
				: t('home_day_title'),
	);
	// With names off (a display) an empty day has no columns to show: the quiet note says it.
	const showDay = $derived(
		data.showsDay &&
			data.shows('day') &&
			!(data.dayFailed && data.dayItems.length === 0) &&
			!(data.showSteps && data.dayItems.length === 0) &&
			(data.showNames || data.dayItems.length > 0),
	);
	// The phone: people with something get a block each; the others share one line.
	const busy = $derived(data.days.people.filter((p) => p.items.length > 0));
	const free = $derived(
		data.members.filter((m) => !busy.some((p) => p.memberId === m.id)).map((m) => m.displayName),
	);
	const memberOf = (id: string) => data.members.find((m) => m.id === id);
	const choresMeta = (id: string) => {
		const left = data.choresLeftFor(id);
		return left > 0 ? words.status.choresLeft(left) : undefined;
	};
	// With names off (a display) the things for anyone are the whole day, the family's.
	const anyone = $derived({
		displayName: data.showNames ? words.anyone : words.family,
		color: 'var(--ink-soft)',
		anyone: true,
	});
	// Beside things for everyone, an empty person column does not say nothing is planned for them.
	const personWords = (name: string) =>
		data.days.family.length > 0 ? { ...words.day, nothing: words.nothingOwn(name) } : words.day;
	/** One column for everything holds more before "+n more". */
	const anyoneMax = $derived(data.showNames ? (fit ? perPerson : undefined) : perAnyone);
	/** What is ahead has one label for its cards: its menu hides the card when it is the only one. */
	const aheadMenu = $derived(
		data.aheadCards.length === 1 && data.aheadCards[0]
			? data.menuForCard(data.aheadCards[0])
			: undefined,
	);
	const modes = $derived([
		{ value: 'family', label: words.nextUp.family },
		{ value: 'me', label: words.nextUp.me },
	]);

	/* ───────────── where things stand ───────────── */

	const editing = $derived(edit?.editing ?? false);
	/** Arranging the columns in place (wide), or as one list (narrow). */
	const boarded = $derived(editing && wide.current);
	const listed = $derived(editing && !wide.current);
	const units = $derived(broadsheetUnits(data, threeCols));
	const movable = $derived(new Set(movableUnits(data, units).map((u) => u.id)));
	const resolved = $derived(resolveColumns(data.layout?.columns, units));
	const order = $derived(phoneOrder(units, data.layout, data.familyMode));
	const unitOf = (id: string) => units.find((u) => u.id === id);
	const nameOf = (id: string) => {
		const unit = unitOf(id);
		return unit ? unitName(data, unit) : id;
	};

	let root = $state<HTMLElement>();
	const arrange = new Arrange({
		columns: () => resolved.map((ids) => ids.filter((id) => movable.has(id))),
		save: (columns) => void edit?.arrange({ columns: keepColumns(data.layout?.columns, columns) }),
		name: nameOf,
		root: () => root,
		say: (what, id, place) => sayMove(nameOf(id), what, place, 3),
	});
	const shownColumns = $derived(boarded ? arrange.columns : resolved);

	/** A unit's place in a phone's one column. */
	function o(id: string): number {
		const own = unitOf(id)?.o ?? 50;
		if (!order) return own;
		const at = order.indexOf(id);
		if (at >= 0) return at * 2 + 10;
		// What is not dragged: the first steps stay after Needs you, the rest at the end.
		return id === 'steps' ? order.indexOf('needs') * 2 + 11 : 1000 + own;
	}
	/** The weather stands beside the clock on a phone only when it comes right after it. */
	const paired = $derived(!order || order[order.indexOf('clock') + 1] === 'weather');

	/** Nothing in it just now: arranging says so, as the page will not show it. */
	function empty(id: string): boolean {
		if (id === 'needs') return data.needsTotal === 0;
		if (id === 'ahead') return data.aheadTotal === 0;
		if (!present(id)) return true;
		return root?.querySelector(`[data-key="${id}"]`)?.textContent?.trim() === '';
	}

	const cardsOf = (id: string) => blockCards(data).filter((c) => blockOfCard(c) === id);
	const cardProps = (c: Card) =>
		data.glanceCards.includes(c)
			? data.propsFor(c, 'wide', 'glance')
			: data.propsFor(c, data.dayCards.includes(c) ? 'wide' : rowSize);

	/** Whether a unit has anything to put on the page now (without it, no element). */
	function present(id: string): boolean {
		switch (id) {
			case 'photo':
				return Boolean(data.photoOfTheDay);
			case 'steps':
				return data.showSteps;
			case 'next':
				return (
					data.shows('next') &&
					Boolean(data.hero || data.nothingForMe || data.showEvening || data.quietDay)
				);
			case 'day':
				return showDay;
			case 'family':
				return data.members.length > 0 && data.shows('family') && (wide.current || data.hasNotes);
			case 'nextDays':
				return data.showNext;
			case 'done':
				return Boolean(data.doneLine);
			case 'search':
				return !data.familyMode;
			case 'capture':
				return data.showCapture;
			case 'quiet':
				return Boolean(data.quiet);
			case 'foot':
				return data.footCards.length > 0;
			case data.mealsBlock?.id:
				return data.meals.length > 0 || cardsOf(id).length > 0;
			case data.countsBlock:
				return data.rings.length > 0 || cardsOf(id).length > 0;
			default:
				return true;
		}
	}

	/** The element a unit stands in. */
	function frame(id: string) {
		const blk = (rest = '') => ({ tag: 'div', class: rest ? `blk ${rest}` : 'blk' });
		const section = (rest = '') => ({ ...blk(rest), tag: 'section' });
		switch (id) {
			case 'clock':
				return { tag: 'header', class: 'head' };
			case 'weather':
				return blk('weather empty:hidden');
			case 'photo':
				return { ...blk('photo'), drop: 'photo' as const };
			case 'next':
				return data.hero
					? blk('hero')
					: data.nothingForMe
						? { ...blk('none-for-me'), testid: 'next-up-none' }
						: {
								...section('serif-note'),
								testid: data.showEvening ? 'evening' : 'quiet-day',
							};
			case 'day':
				return blk('dayblk');
			case 'needs':
				return {
					...section(data.needsTotal === 0 && !boarded ? 'hidden' : ''),
					labelledby: 'needs-title',
					testid: 'needs-you',
				};
			case 'ahead':
				return {
					...section(data.aheadTotal === 0 && !boarded ? 'hidden' : ''),
					labelledby: 'ahead-title',
					drop: 'extras' as const,
				};
			case 'family':
				return { ...blk(), drop: 'family' as const };
			case 'nextDays':
				return { ...blk(), drop: 'extras' as const };
			case 'search':
				return blk('search');
			case 'capture':
				return blk('max-md:hidden');
			case 'foot':
				return { ...blk('foot'), testid: 'today-foot' };
			case 'steps':
			case 'done':
			case 'quiet':
				return blk();
			case data.mealsBlock?.id:
				return { ...blk(), drop: 'extras' as const };
			case data.countsBlock:
				return { ...blk('chores empty:hidden'), drop: 'chores' as const };
			default:
				return cardsOf(id).some((c) => data.glanceCards.includes(c))
					? { ...blk('empty:hidden'), drop: 'extras' as const }
					: blk('empty:hidden');
		}
	}
</script>

{#snippet head()}
	<div class="clockrow">
		{#if data.shows('clock')}
			<div class="time" style:--clock-em={clockEm}>
				<Clock now={data.now} format={data.format} />
				<DateLine now={data.now} format={data.format} heading />
			</div>
		{/if}
		{#if status}
			<div class="status" data-testid="display-status">{@render status()}</div>
		{:else}
			<div class="bell empty:hidden md:hidden">
				{#if edit && !editing}
					<button
						type="button"
						class="text-ink-soft hover:bg-idle grid size-11 place-items-center rounded-xl"
						aria-label={t('edit_today')}
						onclick={edit.start}
					>
						<LayoutDashboard class="size-5" aria-hidden="true" />
					</button>
				{/if}
				<Slot name="today.head" />
			</div>
		{/if}
	</div>
	{#if !data.familyMode && data.shows('greeting')}
		<p class="sentence" aria-live="polite" data-testid="day-sentence">
			{#if data.settled}{#each data.sentence as run}{#if run.bold}<b>{run.text}</b
						>{:else}{run.text}{/if}{/each}{:else}&nbsp;{/if}
		</p>
	{/if}
{/snippet}

{#snippet next()}
	{#if !data.shows('next')}
		<!-- The next thing is hidden here: nothing takes its place. -->
	{:else if data.hero}
		<NextUpHero
			item={data.hero}
			now={data.now}
			format={data.format}
			words={words.nextUp}
			member={data.heroMember}
			mode={data.mode}
			onmode={(mode: NextUpMode) => void data.setMode(mode)}
			familyMode={data.familyMode}
		/>
	{:else if data.nothingForMe}
		<p class="font-serif">{words.noneForMe}</p>
		<Segmented
			options={modes}
			value={data.mode}
			label={words.nextUp.toggle}
			size="sm"
			onchange={(mode) => void data.setMode(mode as NextUpMode)}
		/>
	{:else if data.showEvening}
		<h2 class="font-serif">{t('home_evening_title')}</h2>
		<p class="font-serif">{data.eveningText}</p>
	{:else if data.quietDay}
		<h2 class="font-serif">{t('home_quiet_title')}</h2>
		<p class="font-serif">
			{data.quietText}
		</p>
	{/if}
{/snippet}

{#snippet day()}
	{#if showDay}
		<TodayBlock block={data.menuFor('day')}>
			<TodaySection title={dayTitle} href={data.dayHref} more={t('home_day_link')}>
				{#if columns}
					<!-- Without names (a display may hide them) there are no columns, nor their colors. -->
					<div class="mcols" class:none={data.days.people.length === 0} data-testid="member-days">
						{#each data.days.people as person (person.memberId)}
							{@const m = memberOf(person.memberId)}
							{#if m}
								<MemberDay
									member={m}
									items={dayOf(person.items, perPerson)}
									now={data.now}
									format={data.format}
									words={personWords(m.shortName ?? m.displayName)}
									nextId={data.hero?.id ?? null}
									meta={choresMeta(m.id)}
									max={fit ? perPerson : undefined}
								/>
							{/if}
						{/each}
					</div>
					{#if data.days.family.length > 0}
						<!-- What is for everyone runs across, under the people, on their colors. -->
						<div
							class="together"
							class:alone={data.days.people.length === 0}
							data-testid="member-days-together"
						>
							{#if data.days.people.length > 0}
								<div class="colors" aria-hidden="true">
									{#each data.members as m (m.id)}<i style={colorVars('m', m.color)}></i>{/each}
								</div>
							{/if}
							<MemberDay
								member={anyone}
								items={dayOf(data.days.family, anyoneMax ?? 3)}
								now={data.now}
								format={data.format}
								words={words.day}
								nextId={data.hero?.id ?? null}
								max={anyoneMax}
								flow
							/>
						</div>
					{/if}
				{:else}
					<div class="mstack" data-testid="member-days">
						{#each busy as person (person.memberId)}
							{@const m = memberOf(person.memberId)}
							{#if m}
								<MemberDay
									member={m}
									items={person.items}
									now={data.now}
									format={data.format}
									words={words.day}
									variant="stack"
									nextId={data.hero?.id ?? null}
								/>
							{/if}
						{/each}
						{#if data.days.family.length > 0}
							<MemberDay
								member={anyone}
								items={data.days.family}
								now={data.now}
								format={data.format}
								words={words.day}
								variant="stack"
								nextId={data.hero?.id ?? null}
							/>
						{/if}
						{#if free.length > 0 && !data.dayFailed}
							<p class="free font-serif">
								{data.days.family.length > 0
									? words.nothingOwn(words.names(free))
									: words.nothingFor(words.names(free))}
							</p>
						{/if}
					</div>
				{/if}
			</TodaySection>
		</TodayBlock>
	{/if}
{/snippet}

{#snippet nextDaysList()}
	<ol class="nextdays" data-testid="next-days">
		{#each data.nextDaysItems as item (item.id)}
			{@const timed = groupOf(item) === 1 && item.start !== undefined && !item.nominal}
			{@const color = data.colorOf(item)}
			<li>
				<svelte:element this={item.href ? 'a' : 'div'} href={item.href || undefined} class="row">
					<span class="d font-display">{data.dayLabel(item.day)}</span>
					<span class="w">
						<i style:background-color={color || 'var(--ink-soft)'} aria-hidden="true"></i>
						<b>{item.title}</b>
					</span>
					<small>{timed ? data.clock(item.start as number) : t('home_next_all_day')}</small>
				</svelte:element>
			</li>
		{/each}
	</ol>
{/snippet}

{#snippet needs()}
	<div class="labelrow">
		<span class="dot" aria-hidden="true"></span>
		<h2 id="needs-title" class="label">
			{t('home_needs_title')}<span class="count">{data.needsTotal}</span>
		</h2>
		<!-- The link fits what is listed: none for the AI setup row alone. -->
		{#if share && data.needsCardsTotal > 0}
			<a href={share.path} class="more">{t('home_needs_link')}</a>
		{/if}
		<TodayBlock block={data.menuFor('needs')}><TodayBlockMenu /></TodayBlock>
	</div>
	<div class="needs">
		{#each data.needsCards as c (c.id)}
			<Slot name="dashboard.card" contributions={[c]} props={data.propsFor(c, 'wide')} />
		{/each}
		{#if data.showAiRow}
			<TodayRow
				variant="needs"
				title={t('home_ai_row_title')}
				meta={t('home_ai_missing_text')}
				wrap
				href="/settings/ai"
			>
				{#snippet trailing()}
					<button type="button" class="ghost" onclick={() => data.dismissAi()}
						>{t('home_ai_row_dismiss')}</button
					>
					<a href="/settings/ai" class="soft">{t('home_ai_missing_action')}</a>
				{/snippet}
			</TodayRow>
		{/if}
	</div>
{/snippet}

<!-- Phones leave the family's statuses out: the stacked day below already says what each one
     does. What it cannot say (where they are) stands in a strip, when there is something. -->
{#snippet family()}
	<TodayBlock block={data.menuFor('family')}>
		<TodaySection title={words.family}>
			<FamilyList
				people={data.statuses}
				label={words.family}
				variant={wide.current ? 'list' : 'strip'}
			/>
		</TodaySection>
	</TodayBlock>
{/snippet}

{#snippet cards(id: string)}
	{#if id === data.countsBlock && data.rings.length > 0}
		<TodayBlock block={data.menuFor(data.countsBlock)}>
			<TodaySection title={words.choresToday} href={data.countsHref} more={words.chores}>
				<ChoreRings
					rings={data.rings}
					label={words.chores}
					name={(r) => words.choreRing(r.name, r.done, r.total)}
				/>
			</TodaySection>
		</TodayBlock>
	{/if}
	{#each cardsOf(id) as c (c.id)}
		<TodayBlock block={data.menuForCard(c)}>
			<Slot name="dashboard.card" contributions={[c]} props={cardProps(c)} />
		</TodayBlock>
	{/each}
{/snippet}

{#snippet content(id: string)}
	{#if id === 'clock'}
		{@render head()}
	{:else if id === 'weather'}
		{#each data.atmosphere as c (c.id)}
			<Slot
				name="today.atmosphere"
				contributions={[c]}
				props={{
					form: 'block',
					variant: 'serif',
					strip: gone('atmosphere') ? 'none' : 'tiles',
					familyMode: data.familyMode,
					report: data.atmosphereReporter(c.id),
				}}
			/>
		{/each}
	{:else if id === 'photo'}
		{#if data.photoOfTheDay}
			<PhotoTile
				src={data.photoOfTheDay.src}
				label={data.photoOfTheDay.label}
				height={wide.current ? 150 : 180}
			/>
		{/if}
	{:else if id === 'steps'}
		{#if data.openDay && data.shows('next')}
			<OpenDay href={data.openDay.href} action={data.openDay.action} />
		{/if}
		<FirstSteps steps={data.steps} onhide={() => data.hideSteps()} />
	{:else if id === 'next'}
		{@render next()}
	{:else if id === 'day'}
		{@render day()}
	{:else if id === 'needs'}
		{@render needs()}
	{:else if id === 'family'}
		{#if data.members.length > 0}{@render family()}{/if}
	{:else if id === 'nextDays'}
		{#if data.showNext}
			<TodayBlock block={data.menuFor('nextDays')}>
				<TodaySection title={t('home_next_title')} href={data.dayHref} more={t('home_next_link')}>
					{@render nextDaysList()}
				</TodaySection>
			</TodayBlock>
		{/if}
	{:else if id === 'ahead'}
		<TodayBlock block={aheadMenu}>
			<div class="labelrow">
				<h2 id="ahead-title" class="label">{t('home_ahead_title')}</h2>
				<TodayBlockMenu />
			</div>
		</TodayBlock>
		<div class="ahead">
			{#each data.aheadCards as c (c.id)}
				<TodayBlock block={data.menuForCard(c)}>
					<Slot name="dashboard.card" contributions={[c]} props={data.propsFor(c, 'wide')} />
				</TodayBlock>
			{/each}
		</div>
	{:else if id === 'done'}
		{#if data.doneLine}<QuietLine text={data.doneLine} testid="done-line" />{/if}
	{:else if id === 'search'}
		<SearchBox floating />
	{:else if id === 'capture'}
		<!-- The capture box is a desktop shortcut (phones have the Quick add tab). -->
		<TodaySection title={t('home_capture_title')}>
			<Slot name="today.capture" />
		</TodaySection>
	{:else if id === 'quiet'}
		{#if data.quiet}<QuietLine text={data.quiet} />{/if}
	{:else if id === 'foot'}
		{#each data.footCards as c (c.id)}
			<TodayBlock block={data.menuForCard(c)}>
				<Slot name="dashboard.card" contributions={[c]} props={data.propsFor(c, 'wide')} />
			</TodayBlock>
		{/each}
	{:else if id === data.mealsBlock?.id}
		{#if data.meals.length > 0}
			<TodayBlock block={data.menuFor(id)}>
				<TodaySection title={words.kitchen}>
					<ul class="meals">
						{#each data.meals as meal (meal.id)}
							<li>
								<svelte:element
									this={meal.href ? 'a' : 'span'}
									href={meal.href || undefined}
									class="meal">{meal.title}</svelte:element
								>
							</li>
						{/each}
					</ul>
				</TodaySection>
			</TodayBlock>
		{/if}
		{@render cards(id)}
	{:else}
		{@render cards(id)}
	{/if}
{/snippet}

{#snippet unit(id: string)}
	{@const f = frame(id)}
	{@const drag = boarded && arrange.drag?.id === id ? arrange.drag : null}
	<svelte:element
		this={f.tag}
		class={f.class}
		class:gone={'drop' in f && gone(f.drop as FitDrop)}
		class:dragged={drag}
		data-drop={'drop' in f ? f.drop : undefined}
		data-testid={'testid' in f ? f.testid : undefined}
		aria-labelledby={'labelledby' in f ? f.labelledby : undefined}
		data-key={id}
		data-unit={boarded ? id : undefined}
		style={drag ? `left:${drag.left}px;top:${drag.top}px;width:${drag.width}px` : undefined}
		style:--o={o(id)}
		use:still={boarded}
	>
		{@render content(id)}
		{#if boarded}
			<span class="unit-name" data-tools aria-hidden="true"
				>{nameOf(id)}<small>{t('edit_empty')}</small></span
			>
			<!-- A block that keeps its heading when it has nothing says so under it. -->
			{#if (id === 'needs' && data.needsTotal === 0) || (id === 'ahead' && data.aheadTotal === 0)}
				<small class="still-empty" data-tools>{t('edit_empty')}</small>
			{/if}
			<div class="tools" data-tools>
				<ArrangeGrip {arrange} {id} class="bg-primary text-primary-foreground !size-9" />
				<button
					type="button"
					class="border-line bg-surface text-ink hover:bg-idle grid size-9 place-items-center rounded-xl border"
					aria-label={t('edit_remove', { name: nameOf(id) })}
					onclick={() => edit?.hide(unitOf(id)?.blocks ?? [id])}
				>
					<X class="size-5" aria-hidden="true" />
				</button>
			</div>
		{/if}
	</svelte:element>
{/snippet}

{#snippet stack(column: number)}
	{@const before = boarded ? arrange.slotBefore(column) : null}
	{#each shownColumns[column] ?? [] as id (id)}
		{#if before === id}{@render dropSlot()}{/if}
		{#if boarded || present(id)}{@render unit(id)}{/if}
	{/each}
	{#if before === ''}{@render dropSlot()}{/if}
	<!-- Keeps an emptied column standing, as a place to drop into. -->
	{#if boarded}<div class="blk floor" aria-hidden="true"><span></span></div>{/if}
{/snippet}

{#snippet dropSlot()}
	<div
		class="blk drop"
		style:height="{Math.min(arrange.drag?.height ?? 64, 200)}px"
		aria-hidden="true"
	>
		{t('edit_drop_here')}
	</div>
{/snippet}

{#if listed && edit}
	<ArrangeList {data} {edit} {units} {order} {empty} />
{/if}

<div
	class="bs"
	class:fm={data.familyMode}
	class:shift={fit?.shift}
	class:pending={!shown}
	class:paired
	class:editing={boarded}
	class:away={listed}
	bind:this={root}
	aria-busy={!shown}
	data-testid="today-body"
	data-settled={shown}
	data-layout="broadsheet"
>
	<div class="col atm" data-column="atmosphere" data-drop-column="0" use:masonry>
		{@render stack(0)}
	</div>
	<div class="col plan" data-column="day" data-drop-column="1">
		{@render stack(1)}
	</div>
	<div class="col fam" data-column="family" data-drop-column="2">
		{@render stack(2)}
	</div>

	{#if band}
		<!-- A display's widgets: after the day, or from 1280 px under the column with room. -->
		<div class="widgets" style:--o={order ? 2000 : 19}>{@render band()}</div>
	{/if}
	{#if boarded}<p class="sr-only" aria-live="assertive">{arrange.message}</p>{/if}
</div>

<style>
	/* The phone first: one column, the blocks in the order of `--o`. */
	/* Today keeps its own faces (its clock and date name theirs), not the pages' body face. */
	.bs {
		--font-title: 'Figtree Variable', var(--font-family);
		font-family: 'Figtree Variable', ui-sans-serif, system-ui, sans-serif;
		--ramp-clock: 3.5rem;
		--ramp-date: 1.5rem;
		--ramp-countdown: 5.25rem;
		--ramp-hero: 2.375rem;
		--ramp-big: 3.5rem;
		--ramp-sentence: 1.125rem;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 24px;
		max-width: 88rem;
	}
	.col {
		display: contents;
	}
	.col > * {
		order: var(--o, 50);
		min-width: 0;
	}
	/* Until the page has settled only the head shows; the rest is mounted, hidden. */
	.pending {
		visibility: hidden;
	}
	.pending .head {
		visibility: visible;
	}
	.blk {
		transition: opacity 150ms;
	}
	.pending .blk {
		opacity: 0;
	}
	@media (prefers-reduced-motion: reduce) {
		.blk {
			transition: none;
		}
	}

	/* A phone: the clock and date on the left, the weather window beside them. */
	@media (width < 40rem) {
		.bs.paired:not(.fm):has(> .col > .weather :global([data-testid='weather-block'])) {
			grid-template-columns: minmax(0, 1fr) 8.75rem;
			column-gap: 14px;
		}
		.bs.paired:not(.fm):has(> .col > .weather :global([data-testid='weather-block'])) > .col > * {
			grid-column: 1 / -1;
		}
		.bs.paired:not(.fm):has(> .col > .weather :global([data-testid='weather-block'])) .head {
			grid-column: 1;
			align-content: start;
		}
		.bs.paired:not(.fm):has(> .col > .weather :global([data-testid='weather-block'])) .weather {
			grid-column: 2;
			align-self: start;
		}
		/* The narrow column beside the window has no room for the buttons next to the clock, least
		   of all at a large text size: they take a row of their own on top, the weekday at its
		   other end, and the clock keeps the column's whole width. */
		.bs.paired:not(.fm):has(> .col > .weather :global([data-testid='weather-block'])):has(
				.bell:not(:empty)
			) {
			position: relative;
		}
		.bs.paired:not(.fm):has(> .col > .weather :global([data-testid='weather-block'])):has(
				.bell:not(:empty)
			)
			:is(.head, .weather) {
			padding-block-start: calc(2.75rem + 10px);
		}
		.bs.paired:not(.fm):has(> .col > .weather :global([data-testid='weather-block'])) .bell {
			position: absolute;
			inset-block-start: 0;
			inset-inline-end: 0;
		}
		.bs.paired:not(.fm):has(> .col > .weather :global([data-testid='weather-block'])):has(
				.bell:not(:empty)
			)
			.time
			:global(.weekday) {
			position: absolute;
			inset-block-start: 0;
			inset-inline-start: 0;
			display: flex;
			align-items: center;
			height: 2.75rem;
		}
		/* The next hours do not fit the narrow window; the day's range in it says enough. */
		.bs.paired:not(.fm) .weather :global([data-testid='hourly-strip']) {
			display: none;
		}
	}

	/* ── arranging ── */
	.away {
		display: none;
	}
	.editing {
		position: relative;
		/* Room for the tools that stand above a block, clear of the link its label may have. */
		padding-block-start: 34px;
	}
	.editing .col {
		gap: 46px;
	}
	.editing .col > [data-unit] {
		position: relative;
		min-height: 64px;
		border-radius: 16px;
		outline: 1.5px dashed var(--primary);
		outline-offset: 6px;
	}
	.editing .col > [data-unit].dragged {
		position: absolute;
		/* Above the sticky bar and the sidebar. */
		z-index: 40;
		background: var(--wall);
		rotate: -2deg;
		box-shadow: 0 18px 40px color-mix(in srgb, var(--ink) 25%, transparent);
	}
	.editing .col > [data-unit].hidden {
		display: block;
	}
	.tools {
		position: absolute;
		z-index: 5;
		inset-block-start: -40px;
		inset-inline-end: -10px;
		display: flex;
		gap: 4px;
	}
	/* A block with nothing in it now still says what it is. */
	.unit-name small {
		display: block;
		font-size: 0.75rem;
		font-weight: 400;
	}
	.unit-name {
		display: none;
		padding: 20px 12px;
		font-size: 0.875rem;
		font-weight: 700;
		color: var(--ink-soft);
	}
	.editing .col > [data-unit]:not(:has(> :not([data-tools]))) > .unit-name {
		display: block;
	}
	.still-empty {
		display: block;
		font-size: 0.75rem;
		color: var(--ink-soft);
	}
	.editing .col > [data-unit]:not(:has(> :not([data-tools]))) > .still-empty {
		display: none;
	}
	.drop {
		display: grid;
		place-items: center;
		border: 2px dashed var(--primary);
		border-radius: 16px;
		background: var(--tint);
		font-size: 0.875rem;
		font-weight: 700;
		color: var(--primary);
	}
	.floor {
		min-height: 48px;
	}

	/* ── the head ── */
	.head {
		display: grid;
		gap: 10px;
		min-width: 0;
	}
	/* The phone's only: from 768 px the side bar has the bell and the page's end the editing. */
	@media (max-width: 767.98px) {
		.bell:not(:empty) {
			display: flex;
			align-items: center;
			gap: 2px;
		}
	}
	.clockrow {
		display: flex;
		align-items: flex-start;
		gap: 12px;
	}
	.time {
		display: grid;
		gap: 6px;
		min-width: 0;
		flex: 1;
	}
	/* A display's pills: beside the clock when there is room, else under it. The clock keeps its
	   own width, so a pill that does not fit beside it wraps instead of lying over the digits. */
	/* The clock never runs out of its column: a 12-hour clock with its day period is wider than
	   the atmosphere column at the ramp's size, so its width in em caps its size. Not beside a
	   display's pills, which wrap under the clock instead. */
	.clockrow:not(:has(.status)) > .time {
		container-type: inline-size;
	}
	.time :global(.clock) {
		font-size: min(var(--ramp-clock), calc(100cqi / var(--clock-em, 2.6)));
	}
	.clockrow:has(.status) {
		flex-wrap: wrap;
	}
	.clockrow:has(.status) > .time {
		flex: 1 1 auto;
		min-width: min-content;
	}
	.status {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}
	.status:empty {
		display: none;
	}
	.sentence {
		max-width: 36ch;
		font-size: 0.9375rem;
		line-height: 1.4;
		color: var(--ink-soft);
	}
	.sentence b {
		font-weight: 700;
		color: var(--ink);
	}
	.search {
		display: none;
	}

	/* ── the day ── */
	.serif-note {
		display: grid;
		gap: 6px;
		max-width: 34ch;
	}
	.serif-note h2,
	.serif-note p,
	.none-for-me p {
		font-size: calc(var(--ramp-sentence) * 1.2);
		font-style: italic;
		font-weight: 400;
		line-height: 1.2;
		color: var(--ink);
	}
	.serif-note p {
		color: var(--ink-soft);
	}
	.none-for-me {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
	}
	.together {
		display: grid;
		gap: 0;
		margin-top: 14px;
		min-width: 0;
	}
	.together .colors {
		display: flex;
		height: 5px;
		border-radius: 3px;
		overflow: hidden;
	}
	.together .colors i {
		flex: 1;
		background: var(--m);
	}
	.together :global(.mday) {
		border-top: 0;
	}
	.mcols.none {
		display: none;
	}
	.together.alone {
		margin-top: 0;
	}
	.mcols {
		display: grid;
		/* Six people keep one row where there is room: a sixth of it, between 5 and 6.5 rem. */
		grid-template-columns: repeat(
			auto-fit,
			minmax(max(5rem, min(6.5rem, calc((100% - 5 * 14px) / 6))), 1fr)
		);
		gap: 18px 14px;
	}
	/* A name longer than its column breaks rather than running into the next one. */
	.mcols :global(.mday .free) {
		overflow-wrap: anywhere;
	}
	.mstack {
		display: grid;
		gap: 14px;
	}
	.free {
		padding-inline-start: 15px;
		border-inline-start: 3px solid var(--line);
		font-size: 1rem;
		font-style: italic;
		line-height: 1.25;
		color: var(--ink-soft);
	}
	.nextdays {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.nextdays li + li {
		border-top: 1px solid var(--line);
	}
	.nextdays .row {
		display: grid;
		grid-template-columns: 4.5rem minmax(0, 1fr) auto;
		align-items: center;
		gap: 10px;
		min-height: 44px;
		padding: 0 2px;
		border-radius: 8px;
		color: var(--ink);
		text-decoration: none;
	}
	.nextdays a.row:hover b {
		text-decoration: underline;
	}
	.nextdays .d {
		font-size: 1.0625rem;
		font-weight: 600;
		letter-spacing: 0.02em;
		text-transform: uppercase;
		color: var(--ink-soft);
	}
	.nextdays .w {
		display: flex;
		align-items: center;
		gap: 8px;
		min-width: 0;
	}
	.nextdays i {
		flex: none;
		width: 10px;
		height: 10px;
		border-radius: 50%;
	}
	.nextdays b {
		overflow: hidden;
		font-size: 0.875rem;
		font-weight: 600;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.nextdays small {
		font-size: 0.8125rem;
		color: var(--ink-soft);
		white-space: nowrap;
	}
	.ahead {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
		gap: 8px 16px;
	}

	/* ── the family ── */
	.label {
		min-width: 0;
		overflow-wrap: anywhere;
		font-size: var(--ramp-label, 13px);
		font-weight: 700;
		letter-spacing: var(--ramp-label-tracking, 0.06em);
		text-transform: uppercase;
		color: var(--ink-soft);
	}
	.labelrow {
		display: flex;
		align-items: baseline;
		gap: 8px;
		min-height: 24px;
		margin-bottom: 10px;
	}
	/* The ⋯ ends the label row, beside the link when there is one. */
	.labelrow > :global(.today-block-menu) {
		margin-inline-start: auto;
	}
	.labelrow > .more ~ :global(.today-block-menu) {
		margin-inline-start: 0;
	}
	.dot {
		flex: none;
		align-self: center;
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--attention);
	}
	.count {
		margin-inline-start: 8px;
		font-weight: 600;
		letter-spacing: 0;
	}
	.more {
		flex: none;
		margin-inline-start: auto;
		font-size: 0.75rem;
		font-weight: 700;
		color: var(--ink-soft);
	}
	.more:hover {
		color: var(--ink);
	}
	.needs {
		overflow: hidden;
		border-inline-start: 3px solid var(--attention);
		border-radius: 14px;
		background: var(--surface);
		box-shadow: var(--shadow-lit);
	}
	.needs > :global(* + *) {
		border-top: 1px solid var(--line);
	}
	.needs .ghost,
	.needs .soft {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		padding: 0 12px;
		border-radius: 8px;
		font-size: 0.875rem;
		font-weight: 700;
	}
	.needs .ghost {
		color: var(--ink-soft);
	}
	.needs .ghost:hover {
		background: var(--idle);
	}
	.needs .soft {
		padding: 0 16px;
		background: var(--idle);
		color: var(--ink);
	}
	.meals {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.meals li + li {
		border-top: 1px solid var(--line);
	}
	.meals .meal {
		display: flex;
		align-items: center;
		min-height: 36px;
		font-size: 0.875rem;
		font-weight: 600;
		color: var(--ink);
		text-decoration: none;
	}
	.meals a.meal:hover {
		text-decoration: underline;
	}
	.foot {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 12px;
	}

	/* The bell sits at the end of the head, also when the clock is hidden. */
	.bell {
		margin-inline-start: auto;
	}

	/* A display leaves out what does not fit its screen. */
	.gone {
		display: none !important;
	}
	.widgets {
		display: contents;
	}

	/* A display held upright (640 to 1023 px): the head and the weather side by side, the day as
	   columns, the smaller blocks in pairs, at the type of 1024 px. */
	@media (min-width: 640px) and (max-width: 1023.98px) {
		.bs.fm {
			--ramp-clock: 5.5rem;
			--ramp-date: 1.75rem;
			--ramp-countdown: 6.5rem;
			--ramp-hero: 2.75rem;
			--ramp-big: 3.25rem;
			grid-template-columns: repeat(2, minmax(0, 1fr));
			grid-auto-flow: row dense;
			gap: 28px 32px;
			align-items: start;
		}
		.fm .col > * {
			grid-column: 1 / -1;
		}
		.fm .atm > .head,
		.fm .atm > .weather,
		.fm .atm > .photo,
		.fm .fam > * {
			grid-column: auto;
		}
	}

	/* The wide arrangements also need their room in rem in the `today` container (Today's
	   page, the style preview, a display): 43.5rem is what a 1024 px window leaves beside the
	   sidebar, 59.5rem a 1280 px one. At the normal text size they switch with the window; with
	   larger text (Settings, Appearance) the columns grow, so a window steps down to the
	   arrangement whose columns still fit. A display has more room than that at every width. */
	/* From 1024 px: the atmosphere is a band on top, the day and the family share the width. */
	@media (min-width: 1024px) {
		@container today (min-width: 43.5rem) {
			.bs {
				--ramp-clock: 5.5rem;
				--ramp-date: 1.75rem;
				--ramp-countdown: 6.5rem;
				--ramp-hero: 2.75rem;
				--ramp-big: 3.25rem;
				--ramp-sentence: 1.125rem;
				grid-template-columns: minmax(0, 1fr) 18.75rem;
				gap: 32px 28px;
				align-items: start;
			}
			.col {
				display: grid;
				grid-template-columns: minmax(0, 1fr);
				align-content: start;
				gap: 26px;
				min-width: 0;
			}
			.col > * {
				order: 0;
			}
			.atm {
				grid-column: 1 / -1;
				grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr) auto;
				align-items: start;
				gap: 28px;
			}
			.atm .photo {
				width: 13rem;
			}
			.plan {
				grid-column: 1;
			}
			.fam {
				grid-column: 2;
			}
		}
	}

	/* Someone who dragged more into the atmosphere's column than its own three (the head, the
	   weather, the photo): cells of one height across the band would leave holes beside a tall
	   one, so the blocks stack column by column instead (`masonry`). */
	@media (min-width: 1024px) {
		@container today (min-width: 43.5rem) and (not (min-width: 59.5rem)) {
			.bs:not(.editing) > .atm:has(> .blk:not(.weather, .photo, .search, .hidden, .gone, :empty)) {
				grid-template-columns: repeat(3, minmax(0, 1fr));
				grid-auto-rows: 1px;
				grid-auto-flow: row dense;
				row-gap: 0;
				margin-block-end: -26px;
			}
			.bs:not(.editing)
				> .atm:has(> .blk:not(.weather, .photo, .search, .hidden, .gone, :empty))
				> * {
				grid-row-end: span var(--span, 1);
			}
		}
	}

	/* What Today hides leaves no empty column (show or hide only: the columns stay the style's).
	   The head without the clock and the sentence is only the phone's bell; a column with nothing
	   to show gives its room to the others. */
	@media (min-width: 768px) {
		.head:not(:has(.time, .sentence, .status)) {
			display: none;
		}
	}
	@media (min-width: 1024px) {
		@container today (min-width: 43.5rem) {
			.bs:not(
					:has(
						> .atm > .head :is(.time, .sentence, .status),
						> .atm > .blk:not(.search, .gone, :empty)
					)
				)
				> .atm {
				display: none;
			}
		}
	}
	@media (min-width: 1024px) {
		@container today (min-width: 43.5rem) and (not (min-width: 59.5rem)) {
			.bs:not(.fm):not(:has(> .fam > :not(.hidden, .gone, :empty))),
			.bs:not(.fm):not(:has(> .plan > :not(.hidden, .gone, :empty))) {
				grid-template-columns: minmax(0, 1fr);
			}
			.bs:not(.fm):not(:has(> .plan > :not(.hidden, .gone, :empty))) > .fam {
				grid-column: 1;
			}
		}
	}

	/* A display from 1024 to 1279 px: the atmosphere on top, the next thing beside the family's
	   blocks, the day across the whole width (a column per person on one row), and the smaller
	   blocks in pairs under it. */
	@media (min-width: 1024px) and (max-width: 1279.98px) {
		.bs.fm {
			grid-auto-flow: row dense;
		}
		.fm .plan,
		.fm .fam {
			display: contents;
		}
		.fm .plan > *,
		.fm .fam > * {
			order: var(--o, 50);
		}
		.fm .atm {
			order: 0;
		}
		.fm .plan > .dayblk {
			grid-column: 1 / -1;
		}
	}

	/* From 1024 px the next-up card is wide enough for the countdown beside the title and the
	   time: a shorter card that leaves the page its balance. */
	@media (min-width: 1024px) {
		@container today (min-width: 43.5rem) {
			.blk.hero > :global(.hero) {
				grid-template-areas:
					'lab lab'
					'title count'
					'meta count';
			}
		}
	}

	/* From 1280 px: three columns, the atmosphere on the left (the design doc's 280 · 1fr · 300). */
	@media (min-width: 1280px) {
		@container today (min-width: 59.5rem) {
			.bs {
				--ramp-date: 1.875rem;
				--ramp-big: 4rem;
				--ramp-sentence: 1.25rem;
				grid-template-columns: 17.5rem minmax(0, 1fr) 18.75rem;
			}
			.atm {
				grid-column: 1;
				grid-template-columns: minmax(0, 1fr);
				gap: 24px;
			}
			.atm .photo {
				width: auto;
			}
			.search {
				display: block;
			}
			.plan {
				grid-column: 2;
			}
			.fam {
				grid-column: 3;
			}

			/* Without the atmosphere, the day and the family take its room. */
			.bs:not(
				:has(
					> .atm > .head :is(.time, .sentence, .status),
					> .atm > .blk:not(.search, .gone, :empty)
				)
			) {
				grid-template-columns: minmax(0, 1fr) 18.75rem;
			}
			.bs:not(
					:has(
						> .atm > .head :is(.time, .sentence, .status),
						> .atm > .blk:not(.search, .gone, :empty)
					)
				)
				> .plan {
				grid-column: 1;
			}
			.bs:not(
					:has(
						> .atm > .head :is(.time, .sentence, .status),
						> .atm > .blk:not(.search, .gone, :empty)
					)
				)
				> .fam {
				grid-column: 2;
			}
			/* Without the family column, the day takes its room. */
			.bs:not(:has(> .fam > :not(.hidden, .gone, :empty))) {
				grid-template-columns: 17.5rem minmax(0, 1fr);
			}
			/* Without the day, the family column takes its room. */
			.bs:not(:has(> .plan > :not(.hidden, .gone, :empty))) {
				grid-template-columns: 17.5rem minmax(0, 1fr);
			}
			.bs:not(:has(> .plan > :not(.hidden, .gone, :empty))) > .fam {
				grid-column: 2;
			}
			/* Only one column with something: it takes the whole width. */
			.bs:not(
					:has(
						> .atm > .head :is(.time, .sentence, .status),
						> .atm > .blk:not(.search, .gone, :empty)
					)
				):not(:has(> .fam > :not(.hidden, .gone, :empty))),
			.bs:not(
					:has(
						> .atm > .head :is(.time, .sentence, .status),
						> .atm > .blk:not(.search, .gone, :empty)
					)
				):not(:has(> .plan > :not(.hidden, .gone, :empty))),
			.bs:not(:has(> .plan > :not(.hidden, .gone, :empty))):not(
					:has(> .fam > :not(.hidden, .gone, :empty))
				) {
				grid-template-columns: minmax(0, 1fr);
			}
			.bs:not(
					:has(
						> .atm > .head :is(.time, .sentence, .status),
						> .atm > .blk:not(.search, .gone, :empty)
					)
				):not(:has(> .plan > :not(.hidden, .gone, :empty)))
				> .fam {
				grid-column: 1;
			}
			.bs:not(:has(> .plan > :not(.hidden, .gone, :empty))):not(
					:has(> .fam > :not(.hidden, .gone, :empty))
				)
				> .atm {
				grid-column: 1;
			}
		}
	}

	/* A display from 1280 px: its widgets on a second row under one column, which the other
	   columns span: under the day, or (`shift`) under the family's column, where a display has
	   only a few small blocks. Counted from the end, so it holds whichever columns show. */
	@media (min-width: 1280px) {
		.bs.fm {
			grid-template-rows: auto 1fr;
			row-gap: 0;
		}
		.fm > .col {
			grid-row: 1 / span 2;
		}
		.fm > .widgets {
			display: grid;
			grid-row: 2;
			grid-column: -3 / -2;
			min-width: 0;
		}
		.fm > .widgets:has(:global(.widget:not(.gone):not(:empty))) {
			padding-top: 26px;
		}
		.bs.fm:not(.shift) > .plan,
		.bs.fm.shift > .fam {
			grid-row: 1;
		}
		.fm.shift > .widgets {
			grid-column: -2 / -1;
		}
		/* Without the family's column the day is the last one: the widgets stay under it. */
		.bs.fm:not(:has(> .fam > :not(.hidden, .gone, :empty))) > .plan {
			grid-row: 1;
		}
		.bs.fm:not(:has(> .fam > :not(.hidden, .gone, :empty))) > .widgets {
			grid-column: -2 / -1;
		}
	}
</style>
