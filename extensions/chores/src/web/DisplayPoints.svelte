<script lang="ts">
	import { Avatar, DisplaySection } from '@famos/ui/famos';
	import { Star } from '@lucide/svelte';
	import type { PointsOverview } from '../contract/index.js';
	import { loadPoints } from './data.js';
	import { useChores } from './i18n.js';
	import { goalOf } from './points.js';
	import PointsBar from './PointsBar.svelte';

	/**
	 * Family display widget: each person's points with a bar toward their own goal, in the family's
	 * member order and never ranked. Only on a display that shows names and colours; read-only.
	 */
	let { rows }: { rows?: number } = $props();
	const { app, t } = useChores();
	let overview = $state<PointsOverview | null>(null);
	async function load() {
		try {
			overview = await loadPoints();
		} catch {
			// Keep what is on screen; the next refresh tries again.
		}
	}
	$effect(() => {
		void load();
		return app.onEvent('chores.', () => void load());
	});
	const shown = $derived(
		(overview?.collectors ?? []).flatMap((c) => {
			const member = app.members().find((m) => m.id === c.memberId);
			return member ? [{ c, member }] : [];
		}),
	);
	const max = $derived(Math.min(shown.length, Math.max(1, rows ?? 4)));
</script>

{#if overview?.on && shown.length > 0}
	<DisplaySection title={t('points_section')} count={t('toward_goal')}>
		{#snippet icon()}<Star class="text-sun" />{/snippet}
		{#each shown.slice(0, max) as { c, member } (c.memberId)}
			{@const goal = goalOf(c.points, c.goalRewardId, overview.rewards, c.memberId)}
			<div
				class="bg-surface shadow-lit flex items-center gap-3.5 rounded-[var(--r-item)] px-3.5 py-3"
			>
				<Avatar name={member.displayName} color={member.color} photo={member.photoUrl} size={44} />
				<div class="grid min-w-0 flex-1 gap-1.5">
					<div class="flex items-baseline gap-2">
						<b class="text-[1.125rem] font-extrabold">{member.displayName.split(' ')[0]}</b>
						{#if goal.reward}
							<span class="text-ink-soft truncate text-[0.9375rem]"
								>{goal.enough
									? t('enough_for_title', { title: goal.reward.title })
									: t('goal_to_go', { title: goal.reward.title, count: goal.toGo })}</span
							>
						{/if}
					</div>
					<PointsBar
						percent={goal.reward ? goal.percent : 0}
						color={member.color}
						height={12}
						label={t('goal_progress')}
					/>
				</div>
				<span class="font-display text-[2.75rem] leading-none font-semibold tabular-nums"
					>{c.points}</span
				>
			</div>
		{/each}
		{#if shown.length > max}<p class="text-ink-soft px-1 text-[0.8125rem]">
				+{shown.length - max}
			</p>{/if}
	</DisplaySection>
{/if}
