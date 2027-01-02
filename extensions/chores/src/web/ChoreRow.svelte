<script lang="ts">
	import { describeRecurrence, formatTime } from '@famos/time';
	import { Avatar, AwaitingMark } from '@famos/ui/famos';
	import { Check, Users } from '@lucide/svelte';
	import type { Chore } from '../contract/index.js';
	import { doneToday, dueLabel, groupOf } from './form.js';
	import { useChores } from './i18n.js';
	import PointsPill from './PointsPill.svelte';

	/**
	 * One chore as a line of a card: a round check (one tap marks it done), the title with how often
	 * or when it is due and whose turn it is, then what it earns and whose it is. Only a late day is
	 * coloured, and the member's colour is on the avatar alone, so it never reads as "late" or "done".
	 */
	let {
		chore,
		today,
		canDo,
		mayTick,
		busy = false,
		waiting = false,
		selected = false,
		showPoints = false,
		ondone,
		onopen,
	}: {
		chore: Chore;
		today: string;
		canDo: boolean;
		/** Whether the viewer can tick chores at all: if not, the mark is a plain status. */
		mayTick: boolean;
		busy?: boolean;
		/** The tap is kept on this device and not sent yet. */
		waiting?: boolean;
		selected?: boolean;
		/** The family uses points: a chore that earns some says how many. */
		showPoints?: boolean;
		ondone: () => void;
		onopen?: () => void;
	} = $props();

	const { app, t } = useChores();
	const ticked = $derived(doneToday(chore, today, app.timeZone()));
	const finished = $derived(ticked || chore.nextDue === null);
	const group = $derived(groupOf(chore, today));
	const who = $derived(app.members().find((m) => m.id === chore.assigneeId));
	// Why the tick is off: someone else's turn (a guest simply cannot tick, and needs no hint).
	const notYourTurn = $derived(
		!finished && !canDo && who ? t('turn_of', { name: who.displayName }) : null,
	);
	const doer = $derived(app.members().find((m) => m.id === chore.lastDone?.memberId));
	const takesTurns = $derived(chore.assigneeIds.length > 1);
	const turn = $derived(
		who ? (takesTurns ? t('turn_of', { name: who.displayName }) : who.displayName) : t('anyone'),
	);
	const due = $derived(dueLabel(chore.nextDue, today, t, app.dateLocale()));
	/** What leads the second line: who did it, how often it comes, or which day it is due. */
	const lead = $derived.by(() => {
		if (ticked && chore.lastDone) {
			const at = formatTime(
				chore.lastDone.doneAt,
				app.timeZone(),
				app.dateLocale(),
				app.hourCycle(),
			);
			return doer ? `${doer.displayName}, ${at}` : at;
		}
		if (finished) return doer ? t('done_by', { name: doer.displayName }) : due;
		if (group !== 'today') return due;
		return chore.recurrence
			? describeRecurrence(chore.recurrence, t, app.dateLocale(), app.weekStart(), chore.startDate)
			: due;
	});
	/** What follows: whose turn; after a tick, when it comes again and for whom. */
	const rest = $derived.by(() => {
		if (ticked) return chore.nextDue ? `${due} · ${turn}` : null;
		return finished ? null : turn;
	});
</script>

<div
	class="flex min-h-14 items-center gap-2 rounded-lg transition-colors {selected ? 'bg-idle' : ''}"
>
	{#if !mayTick}
		<!-- A role that cannot tick sees the state, not a control that never works. -->
		<span class="-ms-2 grid size-11 shrink-0 place-items-center" data-testid="chore-status">
			{#if finished}
				<span class="bg-now text-on-color grid size-[26px] place-items-center rounded-full">
					<Check class="size-4" strokeWidth={3} aria-hidden="true" />
				</span>
			{:else}
				<span class="bg-ink-soft/55 size-2.5 rounded-full" aria-hidden="true"></span>
			{/if}
		</span>
	{:else}
		<button
			type="button"
			onclick={ondone}
			disabled={busy || waiting || finished || !canDo}
			aria-label={notYourTurn
				? `${t('mark_done', { title: chore.title })} (${notYourTurn})`
				: t('mark_done', { title: chore.title })}
			title={notYourTurn ?? undefined}
			class="focus-visible:ring-ring -ms-2 grid size-11 shrink-0 place-items-center rounded-full outline-none focus-visible:ring-2 {finished
				? ''
				: 'disabled:opacity-50'}"
		>
			<span
				class="grid size-[26px] place-items-center rounded-full border-2 transition-colors {finished
					? 'bg-now text-on-color border-transparent'
					: 'border-ink-soft hover:border-now text-transparent'}"
			>
				<Check class="size-4" strokeWidth={3} aria-hidden="true" />
			</span>
		</button>
	{/if}
	<button
		type="button"
		onclick={onopen}
		disabled={!onopen}
		class="focus-visible:ring-ring grid min-h-14 min-w-0 flex-1 grid-cols-[minmax(0,1fr)] content-center gap-px rounded-md py-2 text-start outline-none focus-visible:ring-2"
	>
		<b
			class="line-clamp-2 text-[0.9375rem] leading-snug font-semibold [overflow-wrap:anywhere] {finished
				? 'text-ink-soft line-through'
				: ''}">{chore.title}</b
		>
		<small class="text-ink-soft flex flex-wrap items-center gap-x-1 text-[0.8125rem] leading-snug">
			<!-- The dot ends a part, so a wrapped line never starts with one. -->
			<span class={!finished && group === 'overdue' ? 'text-attention font-bold' : ''}
				>{lead}{#if rest || waiting}&nbsp;&middot;{/if}</span
			>
			{#if rest}<span class="min-w-0 truncate"
					>{rest}{#if waiting}&nbsp;&middot;{/if}</span
				>{/if}
			{#if waiting}
				<span class="shrink-0 font-semibold" data-testid="waiting-mark">{t('waiting_to_send')}</span
				>
			{/if}
			<AwaitingMark id={chore.id} />
		</small>
	</button>
	{#if showPoints && chore.points && chore.nextDue !== null}
		<PointsPill points={chore.points} />
	{/if}
	{#if ticked && doer}
		<Avatar name={doer.displayName} color={doer.color} photo={doer.photoUrl} size={24} />
	{:else if !finished && who}
		<Avatar name={who.displayName} color={who.color} photo={who.photoUrl} size={24} />
	{:else if !finished}
		<span class="bg-idle text-ink-soft grid size-6 shrink-0 place-items-center rounded-full">
			<Users class="size-3.5" aria-hidden="true" />
		</span>
	{/if}
</div>
