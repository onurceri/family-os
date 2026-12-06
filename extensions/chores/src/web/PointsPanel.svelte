<script lang="ts">
	import { todayIn, formatDate, formatTime, addDays } from '@famos/time';
	import { Button } from '@famos/ui/button';
	import { ConfirmButton, Section, SidePanel } from '@famos/ui/famos';
	import type { PointsHistory, PointsOverview } from '../contract/index.js';
	import { type Declined, drafts, loadDeclined, loadHistory } from './data.js';
	import { useChores } from './i18n.js';
	import { goalOf, waitingOf } from './points.js';
	import PointsBar from './PointsBar.svelte';

	/**
	 * One person's points: the numbers, what waits for approval (with the answer one tap away) and
	 * what was approved, by day. A person sees their own, read only.
	 */
	let {
		memberId,
		overview,
		onclose,
		onchanged,
	}: {
		memberId: string | null;
		overview: PointsOverview;
		onclose: () => void;
		onchanged: () => void;
	} = $props();
	const { app, t } = useChores();

	let history = $state<PointsHistory | null>(null);
	let declined = $state<Declined[]>([]);
	let busy = $state(false);
	const member = $derived(app.members().find((m) => m.id === memberId));
	const mine = $derived(overview.collectors.find((c) => c.memberId === memberId));
	const mayDecide = $derived(app.can('chores.rewards.approve') && memberId !== app.me()?.id);
	const goal = $derived(
		mine ? goalOf(mine.points, mine.goalRewardId, overview.rewards, mine.memberId) : null,
	);
	const awaited = $derived(
		app
			.awaitedNew(['chores.creditPoints', 'chores.requestReward'])
			.filter((c) => (c.input as { memberId?: string }).memberId === memberId),
	);
	const waiting = $derived(waitingOf(awaited, memberId ?? ''));
	const rewardsGiven = $derived(history?.entries.filter((e) => e.kind === 'reward').length ?? 0);

	async function load() {
		if (!memberId) return;
		try {
			history = await loadHistory(memberId);
		} catch {
			history = null;
		}
		try {
			declined = memberId ? await loadDeclined(memberId) : [];
		} catch {
			declined = [];
		}
	}
	$effect(() => {
		void memberId;
		void overview;
		history = null;
		declined = [];
		void load();
	});

	async function decide(draftId: string | undefined, verb: 'approve' | 'reject') {
		if (!draftId) return;
		busy = true;
		try {
			await (verb === 'approve' ? drafts.approve(draftId) : drafts.reject(draftId));
			onchanged();
			await load();
		} catch {
			app.toast(t('error'));
		} finally {
			busy = false;
		}
	}

	const today = $derived(todayIn(app.timeZone(), Date.now()));
	const dayOf = (at: number) => todayIn(app.timeZone(), at);
	const dayLabel = (day: string) =>
		day === today
			? t('due_today')
			: day === addDays(today, -1)
				? t('due_yesterday')
				: formatDate(day, app.dateLocale(), { weekday: 'long', day: 'numeric', month: 'long' });
	type Line = PointsHistory['entries'][number] & { declined?: boolean };
	const lines = $derived<Line[]>(
		[
			...(history?.entries ?? []),
			...declined.map((d): Line => ({
				id: d.id,
				kind: d.kind === 'reward' ? 'reward' : 'chore',
				delta: d.kind === 'reward' ? -d.points : d.points,
				title: d.title,
				decidedBy: d.decidedBy,
				at: d.at,
				declined: true,
			})),
		].toSorted((a, b) => b.at - a.at),
	);
	const days = $derived.by(() => {
		const groups: { day: string; entries: Line[] }[] = [];
		for (const entry of lines) {
			const day = dayOf(entry.at);
			const last = groups.at(-1);
			if (last?.day === day) last.entries.push(entry);
			else groups.push({ day, entries: [entry] });
		}
		return groups;
	});
	const who = (id: string | null) => app.members().find((m) => m.id === id)?.displayName ?? '';
	const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
	const sentence = (e: Line) => {
		const time = formatTime(e.at, app.timeZone(), app.dateLocale(), app.hourCycle());
		const name = who(e.decidedBy);
		const kind = e.declined
			? t('history_declined', { name })
			: e.kind === 'reward'
				? t('history_reward_given', { name })
				: e.kind === 'reversal'
					? t('history_taken_back', { name })
					: t('history_approved', { name });
		return `${kind} · ${time}`;
	};
</script>

<SidePanel
	open={memberId !== null}
	title={t('points_of', { name: member?.displayName.split(' ')[0] ?? '' })}
	{onclose}
	closeLabel={t('close')}
>
	<div class="grid gap-7">
		<div
			class="bg-surface grid gap-4 rounded-[var(--r-card)] p-4 shadow-[inset_0_0_0_1px_var(--line)]"
		>
			<div class="grid grid-cols-3 gap-3">
				{#each [[t('points_label'), String(mine?.points ?? 0)], [t('waiting_label'), waiting.coming ? `+${waiting.coming}` : '0'], [t('rewards_label'), String(rewardsGiven)]] as [label, value] (label)}
					<div class="grid gap-1">
						<span class="text-ink-soft text-xs font-semibold tracking-[0.06em] uppercase"
							>{label}</span
						>
						<span class="font-display text-[1.75rem] leading-none font-semibold tabular-nums"
							>{value}</span
						>
					</div>
				{/each}
			</div>
			{#if goal?.reward && member}
				<div class="grid gap-1.5">
					<PointsBar percent={goal.percent} color={member.color} label={t('goal_progress')} />
					<small class="text-ink-soft text-[0.8125rem]"
						>{goal.enough ? t('enough_for') : t('saving_for')}
						<b class="text-ink">{goal.reward.title}</b>{#if !goal.enough}&nbsp;&middot; {t(
								'n_to_go',
								{ count: goal.toGo },
							)}{/if}</small
					>
				</div>
			{/if}
		</div>

		{#if awaited.length > 0}
			<Section label={t('waiting_approval')} count={awaited.length}>
				<div class="bg-surface rounded-[var(--r-card)] shadow-[inset_0_0_0_1px_var(--line)]">
					{#each awaited as change, i (change.draftId ?? i)}
						{@const input = change.input as { title?: string; points?: number; doneAt?: number }}
						{@const credit = change.actionId === 'chores.creditPoints'}
						<div
							class="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2 {i > 0
								? 'border-line border-t'
								: ''}"
						>
							<span class="grid min-w-0 flex-1 basis-40 gap-0.5">
								<b class="truncate text-[0.9375rem] font-semibold">{input.title}</b>
								<small class="text-ink-soft text-[0.8125rem]"
									>{credit
										? `${t('waiting_credit', { points: input.points })}${
												input.doneAt
													? ` · ${t('draft_done_value', {
															time: formatTime(
																input.doneAt,
																app.timeZone(),
																app.dateLocale(),
																app.hourCycle(),
															),
														})}`
													: ''
											}`
										: t('waiting_ask', { points: input.points })}</small
								>
							</span>
							{#if mayDecide}
								<span class="ms-auto flex items-center gap-1.5">
									<ConfirmButton
										label={t('reject')}
										confirmLabel={t('reject_confirm')}
										disabled={busy}
										onconfirm={() => decide(change.draftId, 'reject')}
									/>
									<Button
										class="bg-attention text-on-color hover:bg-attention/90"
										disabled={busy}
										onclick={() => decide(change.draftId, 'approve')}
										>{credit ? t('give_points', { count: input.points }) : t('give_reward')}</Button
									>
								</span>
							{/if}
						</div>
					{/each}
				</div>
			</Section>
		{/if}

		<Section label={t('history')}>
			{#if history && lines.length === 0}
				<p class="bg-idle text-ink-soft rounded-[var(--r-item)] px-3 py-3 text-sm">
					{t('history_empty')}
				</p>
			{:else if history}
				<div
					class="bg-surface overflow-hidden rounded-[var(--r-card)] shadow-[inset_0_0_0_1px_var(--line)]"
				>
					{#each days as group, g (group.day)}
						<div
							class="text-ink-soft px-3 pt-4 pb-1 text-xs font-bold tracking-[0.06em] uppercase {g >
							0
								? 'border-line border-t'
								: ''}"
						>
							{dayLabel(group.day)}
						</div>
						{#each group.entries as entry (entry.id)}
							<div class="border-line flex min-h-14 items-center gap-3 border-t px-3 py-2">
								<span class="grid min-w-0 flex-1 gap-0.5">
									<b
										class="truncate text-[0.9375rem] font-semibold {entry.declined
											? 'text-ink-soft line-through'
											: ''}">{entry.title}</b
									>
									<small class="text-ink-soft truncate text-[0.8125rem]">{sentence(entry)}</small>
								</span>
								<b class="tabular-nums {entry.declined ? 'text-ink-soft line-through' : ''}"
									>{signed(entry.delta)}</b
								>
							</div>
						{/each}
					{/each}
				</div>
			{/if}
		</Section>
	</div>
</SidePanel>
