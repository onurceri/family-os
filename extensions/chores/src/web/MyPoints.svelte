<script lang="ts">
	import { Button } from '@famos/ui/button';
	import { Gift, Hourglass } from '@lucide/svelte';
	import type { PointsOverview } from '../contract/index.js';
	import { useChores } from './i18n.js';
	import { goalOf, waitingOf } from './points.js';
	import PointsBar from './PointsBar.svelte';
	import RewardSheet from './RewardSheet.svelte';

	/**
	 * The lit card above the list for someone who collects points: the number, the bar toward what
	 * they save for, what waits for approval, and the way to a reward.
	 */
	let {
		overview,
		memberId,
		color,
		onchanged,
		onhistory,
	}: {
		overview: PointsOverview;
		memberId: string;
		color: string;
		onchanged: () => void;
		onhistory: () => void;
	} = $props();
	const { app, t } = useChores();

	const mine = $derived(overview.collectors.find((c) => c.memberId === memberId));
	const waiting = $derived(
		waitingOf(app.awaitedNew(['chores.creditPoints', 'chores.requestReward']), memberId),
	);
	const points = $derived(mine?.points ?? 0);
	const shown = $derived(points - waiting.setAside);
	const goal = $derived(goalOf(points, mine?.goalRewardId ?? null, overview.rewards, memberId));
	const mayAsk = $derived(overview.rewards.length > 0);
	let sheet = $state(false);
</script>

{#if mine}
	<section
		aria-label={t('my_points')}
		class="bg-surface shadow-lit mb-6 grid max-w-[34rem] gap-3 rounded-[var(--r-card)] p-4"
		data-testid="my-points"
	>
		<div class="flex items-center gap-2">
			<span class="text-ink-soft text-xs font-bold tracking-[0.06em] uppercase"
				>{t('my_points')}</span
			>
			<button
				type="button"
				onclick={onhistory}
				class="text-ink-soft hover:text-ink ms-auto min-h-8 text-xs font-bold"
				>{t('history')}</button
			>
		</div>
		<div class="flex items-end gap-3">
			<span
				class="type-figure font-display text-[3.5rem] leading-[0.9] font-semibold tabular-nums"
				data-testid="my-points-number">{shown}</span
			>
			<span class="grid pb-1">
				<b class="text-[0.9375rem]">{t('points_unit')}</b>
				<small class="text-ink-soft text-[0.8125rem]"
					>{waiting.setAside > 0
						? t('with_set_aside', { points, count: waiting.setAside })
						: t('to_spend')}</small
				>
			</span>
		</div>
		{#if goal.reward}
			<div class="grid gap-1.5">
				<PointsBar percent={goal.percent} {color} height={10} label={t('goal_progress')} />
				<div class="flex text-[0.8125rem]">
					<span class="text-ink-soft"
						>{goal.enough ? t('enough_for') : t('saving_for')}
						<b class="text-ink">{goal.reward.title}</b></span
					>
					<span class="text-ink-soft ms-auto tabular-nums">{points} / {goal.reward.points}</span>
				</div>
			</div>
		{/if}
		{#if waiting.credits.length > 0 || waiting.asks.length > 0}
			<ul class="border-line grid gap-1.5 border-t pt-3">
				{#each waiting.credits as line, i (i)}
					<li class="flex items-center gap-2 text-[0.875rem]">
						<Hourglass class="text-ink-soft size-[15px] shrink-0" aria-hidden="true" />
						<span class="min-w-0 flex-1 truncate">{line.title}</span>
						<b class="tabular-nums">+{line.points}</b>
						<small class="text-ink-soft">{t('waiting')}</small>
					</li>
				{/each}
				{#each waiting.asks as line, i (i)}
					<li class="flex items-center gap-2 text-[0.875rem]">
						<Hourglass class="text-ink-soft size-[15px] shrink-0" aria-hidden="true" />
						<span class="min-w-0 flex-1 truncate">{line.title}</span>
						<b class="tabular-nums">&minus;{line.points}</b>
						<small class="text-ink-soft">{t('asked')}</small>
					</li>
				{/each}
			</ul>
		{/if}
		{#if mayAsk}
			<div>
				<Button variant="secondary" onclick={() => (sheet = true)}>
					<Gift class="size-4" aria-hidden="true" />{t('get_reward')}
				</Button>
			</div>
		{/if}
	</section>
	<RewardSheet open={sheet} onclose={() => (sheet = false)} {overview} {memberId} {onchanged} />
{/if}
