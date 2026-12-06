<script lang="ts">
	import { Sheet } from '@famos/ui/famos';
	import { Gift } from '@lucide/svelte';
	import type { PointsOverview, RequestRewardInput } from '../contract/index.js';
	import { drafts, requestReward, setGoal } from './data.js';
	import { useChores } from './i18n.js';
	import { goalOf, rewardsFor, waitingOf } from './points.js';
	import PointsPill from './PointsPill.svelte';

	/**
	 * "Get a reward": the rewards this person may ask for, cheapest first. One they can afford has
	 * Ask; the others say how many points are missing, and tapping one makes it the goal.
	 */
	let {
		open,
		onclose,
		overview,
		memberId,
		onchanged,
	}: {
		open: boolean;
		onclose: () => void;
		overview: PointsOverview;
		memberId: string;
		onchanged: () => void;
	} = $props();
	const { app, t } = useChores();

	const mine = $derived(overview.collectors.find((c) => c.memberId === memberId));
	const rewards = $derived(rewardsFor(overview.rewards, memberId));
	const waiting = $derived(
		waitingOf(app.awaitedNew(['chores.creditPoints', 'chores.requestReward']), memberId),
	);
	// What can be asked for: the points less what other waiting requests already set aside.
	const available = $derived((mine?.points ?? 0) - waiting.setAside);
	const goal = $derived(
		goalOf(mine?.points ?? 0, mine?.goalRewardId ?? null, overview.rewards, memberId),
	);
	let busy = $state(false);

	async function ask(reward: (typeof rewards)[number]) {
		busy = true;
		try {
			const { outcome, draftId } = await requestReward({
				rewardId: reward.id,
				memberId: memberId as RequestRewardInput['memberId'],
				points: reward.points,
				title: reward.title,
				balance: mine?.points ?? 0,
			});
			onclose();
			if (outcome === 'drafted' && draftId)
				app.toast(t('asked_toast', { title: reward.title }), {
					label: t('undo'),
					run: () => void drafts.reject(draftId).then(onchanged, () => app.toast(t('error'))),
				});
			else app.toast(t('asked_toast', { title: reward.title }));
			onchanged();
		} catch {
			app.toast(t('error'));
		} finally {
			busy = false;
		}
	}

	async function save(reward: (typeof rewards)[number]) {
		try {
			await setGoal(reward.id);
			app.toast(t('goal_toast', { title: reward.title }));
			onchanged();
		} catch {
			app.toast(t('error'));
		}
	}
</script>

<Sheet
	{open}
	title={t('get_reward')}
	{onclose}
	cancelLabel={t('cancel')}
	half
	testid="reward-sheet"
>
	<div class="grid gap-3">
		<p class="text-ink-soft text-sm">{t('reward_sheet_hint', { count: available })}</p>
		{#if rewards.length === 0}
			<p class="bg-idle text-ink-soft rounded-[var(--r-item)] px-3 py-3 text-sm">
				{t('no_rewards')}
			</p>
		{:else}
			<ul class="border-line grid divide-y overflow-hidden rounded-[var(--r-card)] border">
				{#each rewards as reward (reward.id)}
					{@const affordable = reward.points <= available}
					<li class="flex min-h-14 items-center gap-3 px-3 py-2">
						<span
							class="bg-idle text-ink-soft grid size-9 shrink-0 place-items-center rounded-full"
						>
							<Gift class="size-[18px]" aria-hidden="true" />
						</span>
						<button
							type="button"
							class="grid min-w-0 flex-1 gap-0.5 text-start"
							onclick={() => (affordable ? undefined : save(reward))}
							disabled={affordable}
						>
							<b class="truncate text-[0.9375rem] font-semibold">{reward.title}</b>
							<small class="text-ink-soft flex items-center gap-1.5 text-[0.8125rem]">
								<PointsPill points={reward.points} small />
								{#if goal.reward?.id === reward.id}
									<span class="text-ink font-semibold">&middot; {t('saving_for_this')}</span>
								{/if}
							</small>
						</button>
						{#if affordable}
							<button
								type="button"
								disabled={busy}
								onclick={() => ask(reward)}
								class="bg-idle text-ink min-h-9 rounded-lg px-3.5 text-sm font-bold"
								>{t('ask')}</button
							>
						{:else}
							<span class="text-ink-soft text-[0.8125rem]"
								>{t('n_to_go', { count: reward.points - available })}</span
							>
						{/if}
					</li>
				{/each}
			</ul>
			<p class="text-ink-soft text-[0.8125rem]">{t('reward_goal_hint')}</p>
		{/if}
	</div>
</Sheet>
