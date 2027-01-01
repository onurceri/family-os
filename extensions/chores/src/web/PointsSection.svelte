<script lang="ts">
	import { Avatar, openPath, Section } from '@famos/ui/famos';
	import { Gift, Hourglass } from '@lucide/svelte';
	import type { PointsOverview } from '../contract/index.js';
	import { useChores } from './i18n.js';
	import { goalOf, waitingOf } from './points.js';
	import PointsBar from './PointsBar.svelte';

	/**
	 * For someone who approves: a line per person who collects points, with what waits, the bar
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
					class="hover:bg-idle inline-flex items-center gap-1.5 rounded-[var(--r-ctl)] px-2.5 font-semibold"
				>
					<Gift class="size-[15px]" aria-hidden="true" />{t('rewards')}
				</button>
			{/if}
		{/snippet}
		<ul class="bg-surface border-line shadow-lit rounded-[var(--r-card)] border px-3.5">
			{#each overview.collectors as c (c.memberId)}
				{@const member = app.members().find((m) => m.id === c.memberId)}
				{@const goal = goalOf(c.points, c.goalRewardId, overview.rewards, c.memberId)}
				{@const waiting = waitingOf(awaited, c.memberId)}
				{#if member}
					<li class="border-line min-w-0 border-t first:border-t-0">
						<button
							type="button"
							onclick={() => onopen(c.memberId)}
							data-testid="points-tile"
							class="text-ink focus-visible:ring-ring flex w-full items-center gap-3 rounded-lg py-3 text-start outline-none focus-visible:ring-2"
						>
							<Avatar
								name={member.displayName}
								color={member.color}
								photo={member.photoUrl}
								size={32}
							/>
							<span class="grid min-w-0 flex-1 gap-1">
								<b class="truncate text-[0.9375rem] font-semibold"
									>{member.displayName.split(' ')[0]}</b
								>
								{#if waiting.credits.length + waiting.asks.length > 0}
									<small
										class="text-attention inline-flex items-center gap-1 text-[0.8125rem] font-bold"
									>
										<Hourglass class="size-[13px]" aria-hidden="true" />{t('n_waiting', {
											count: waiting.coming || waiting.asks.length,
										})}
									</small>
								{/if}
								{#if goal.reward}
									<small class="text-ink-soft text-[0.8125rem] leading-snug"
										>{goal.enough
											? t('enough_for_title', { title: goal.reward.title })
											: t('saving_for_to_go', {
													title: goal.reward.title,
													count: goal.toGo,
												})}</small
									>
									<PointsBar
										percent={goal.percent}
										color={member.color}
										height={6}
										label={t('goal_progress')}
									/>
								{/if}
							</span>
							<span class="font-display text-2xl leading-none font-bold tabular-nums"
								>{c.points}<span class="sr-only"> {t('points_unit')}</span></span
							>
						</button>
					</li>
				{/if}
			{/each}
		</ul>
	</Section>
{/if}
