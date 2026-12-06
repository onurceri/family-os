<script lang="ts">
	import { Avatar, openPath, Section } from '@famos/ui/famos';
	import { ChevronRight, Gift, Hourglass } from '@lucide/svelte';
	import type { PointsOverview } from '../contract/index.js';
	import { useChores } from './i18n.js';
	import { goalOf, waitingOf } from './points.js';
	import PointsBar from './PointsBar.svelte';

	/**
	 * For someone who approves: a tile per person who collects points, with what waits, the bar
	 * toward their goal and their points. Opens that person's points panel.
	 */
	let { overview, onopen }: { overview: PointsOverview; onopen: (memberId: string) => void } =
		$props();
	const { app, t } = useChores();
	const awaited = $derived(app.awaitedNew(['chores.creditPoints', 'chores.requestReward']));
	const mayManage = $derived(app.can('chores.rewards.manage'));
</script>

{#if overview.collectors.length > 0}
	<Section label={t('points_section')}>
		{#snippet actions()}
			{#if mayManage}
				<button
					type="button"
					onclick={() => openPath('/settings/points')}
					class="text-ink-soft hover:bg-idle hover:text-ink inline-flex items-center gap-1.5 rounded-[var(--r-ctl)] px-2.5 font-semibold"
				>
					<Gift class="size-[15px]" aria-hidden="true" />{t('rewards')}
				</button>
			{/if}
		{/snippet}
		<ul class="grid grid-cols-[repeat(auto-fill,minmax(min(22rem,100%),1fr))] gap-1.5">
			{#each overview.collectors as c (c.memberId)}
				{@const member = app.members().find((m) => m.id === c.memberId)}
				{@const goal = goalOf(c.points, c.goalRewardId, overview.rewards, c.memberId)}
				{@const waiting = waitingOf(awaited, c.memberId)}
				{#if member}
					<li class="min-w-0">
						<button
							type="button"
							onclick={() => onopen(c.memberId)}
							data-testid="points-tile"
							class="bg-surface text-ink shadow-lit flex w-full items-center gap-3 rounded-[var(--r-item)] px-3 py-2.5 text-start"
						>
							<Avatar
								name={member.displayName}
								color={member.color}
								photo={member.photoUrl}
								size={36}
							/>
							<span class="grid min-w-0 flex-1 gap-1">
								<span class="flex items-baseline gap-2">
									<b class="truncate text-[0.9375rem] font-semibold"
										>{member.displayName.split(' ')[0]}</b
									>
									{#if waiting.credits.length + waiting.asks.length > 0}
										<small class="text-ink-soft inline-flex items-center gap-1 text-[0.8125rem]">
											<Hourglass class="size-[13px]" aria-hidden="true" />{t('n_waiting', {
												count: waiting.coming || waiting.asks.length,
											})}
										</small>
									{/if}
								</span>
								{#if goal.reward}
									<PointsBar
										percent={goal.percent}
										color={member.color}
										height={6}
										label={t('goal_progress')}
									/>
									<small class="text-ink-soft truncate text-[0.8125rem]"
										>{goal.enough
											? t('enough_for_title', { title: goal.reward.title })
											: t('saving_for_to_go', {
													title: goal.reward.title,
													count: goal.toGo,
												})}</small
									>
								{/if}
							</span>
							<span class="grid justify-items-end">
								<span class="font-display text-[1.75rem] leading-none font-semibold tabular-nums"
									>{c.points}</span
								>
								<small class="text-ink-soft text-xs">{t('points_unit')}</small>
							</span>
							<ChevronRight class="text-ink-soft size-3.5" aria-hidden="true" />
						</button>
					</li>
				{/if}
			{/each}
		</ul>
	</Section>
{/if}
