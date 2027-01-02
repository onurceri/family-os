<script lang="ts">
	import { Button } from '@famos/ui/button';
	import {
		Card,
		FieldError,
		fieldAria,
		MemberChips,
		Page,
		PageHeader,
		Row,
		Section,
		SwitchRow,
		openPath,
	} from '@famos/ui/famos';
	import { ChevronRight, Gift, Plus, Send, ShieldCheck } from '@lucide/svelte';
	import { Input } from '@famos/ui/input';
	import {
		type Chore,
		MAX_CHORE_POINTS,
		type PointsSettings,
		type Reward,
	} from '../contract/index.js';
	import {
		loadChores,
		loadPointsSettings,
		setCollectors,
		setPoints,
		setRewardsOn,
	} from './data.js';
	import { useChores } from './i18n.js';
	import PointsPill from './PointsPill.svelte';
	import RewardPanel from './RewardPanel.svelte';

	/**
	 * Settings, Family, Points and rewards: the switch, who collects points, the rewards, what each
	 * chore earns and who approves. Off by default: the app looks as it did until it is switched on.
	 */
	const { app, t } = useChores();
	let settings = $state<PointsSettings | null>(null);
	let chores = $state<Chore[]>([]);
	let on = $state(false);
	let collectors = $state<string[]>([]);
	let failed = $state(false);

	async function load() {
		try {
			const [s, c] = await Promise.all([loadPointsSettings(), loadChores()]);
			settings = s;
			on = s.on;
			collectors = [...s.collectors];
			chores = c.filter((chore) => chore.nextDue !== null || chore.recurrence !== null);
			failed = false;
		} catch {
			failed = true;
		}
	}
	$effect(() => {
		void load();
		return app.onEvent('chores.', () => void load());
	});

	async function toggle(next: boolean) {
		try {
			await setRewardsOn(next);
			await load();
		} catch {
			on = !next;
			app.toast(t('error'));
		}
	}
	async function pick(ids: string[]) {
		collectors = ids;
		try {
			await setCollectors(ids);
		} catch {
			app.toast(t('error'));
			await load();
		}
	}
	$effect(() => {
		// MemberChips binds the list; save it when a chip is toggled.
		if (settings && collectors.join() !== settings.collectors.join()) void pick(collectors);
	});

	/** The chore whose typed number was refused: its box shows the saved value again. */
	let refused = $state<string | null>(null);
	async function savePoints(chore: Chore, input: HTMLInputElement) {
		const text = input.value.trim();
		const n = text === '' ? null : Number(text);
		if (n !== null && (!Number.isInteger(n) || n < 0 || n > MAX_CHORE_POINTS)) {
			refused = chore.id;
			input.value = chore.points ? String(chore.points) : '';
			return;
		}
		refused = null;
		if ((n || null) === (chore.points || null)) return;
		try {
			await setPoints(chore.id, n || null);
			await load();
		} catch {
			input.value = chore.points ? String(chore.points) : '';
			app.toast(t('error'));
		}
	}

	let panel = $state<{ reward: Reward | null } | null>(null);
	const who = (reward: Reward) =>
		reward.memberIds.length === 0
			? t('reward_for_everyone')
			: t('reward_only_for', {
					names: reward.memberIds
						.map((id) => app.members().find((m) => m.id === id)?.displayName ?? '')
						.filter(Boolean)
						.join(', '),
				});

	const approverNames = (ids: readonly string[]) =>
		ids
			.map((id) => app.members().find((m) => m.id === id)?.displayName ?? '')
			.filter(Boolean)
			.join(', ');
</script>

<Page template="settings">
	<PageHeader title={t('points_title')} />

	<div class="grid gap-7">
		<p class="text-ink-soft max-w-[62ch] px-1 text-sm">{t('points_intro')}</p>

		<Card variant="plain">
			<SwitchRow
				id="rewards-on"
				label={t('use_points')}
				hint={on ? t('use_points_hint_on') : t('use_points_hint_off')}
				bind:checked={on}
				onchange={toggle}
			/>
		</Card>

		{#if !on}
			<Section label={t('how_it_works')}>
				<Card variant="quiet" pad>
					<ol class="grid gap-2">
						{#each [{ n: 1, title: t('how_1_title'), hint: t('how_1_hint') }, { n: 2, title: t('how_2_title'), hint: t('how_2_hint') }, { n: 3, title: t('how_3_title'), hint: t('how_3_hint') }] as step (step.n)}
							<li class="flex items-start gap-3 py-1">
								<span
									class="border-line text-ink-soft grid size-7 shrink-0 place-items-center rounded-full border-2 text-sm font-bold"
									>{step.n}</span
								>
								<span class="grid gap-0.5">
									<b class="text-[0.9375rem] font-semibold">{step.title}</b>
									<small class="text-ink-soft text-[0.8125rem]">{step.hint}</small>
								</span>
							</li>
						{/each}
					</ol>
				</Card>
			</Section>
		{:else if settings}
			<Section label={t('who_collects')} count={collectors.length || undefined}>
				<Card variant="plain" pad>
					<div class="grid gap-3">
						<MemberChips members={app.members()} bind:selected={collectors} multiple />
						<small class="text-ink-soft text-[0.8125rem]">
							{collectors.length === 0 ? t('pick_collectors') : t('collectors_hint')}
						</small>
					</div>
				</Card>
			</Section>

			<Section label={t('rewards')} count={settings.rewards.length}>
				{#snippet actions()}
					<Button variant="ghost" onclick={() => (panel = { reward: null })}>
						<Plus class="size-4" aria-hidden="true" />{t('add_reward')}
					</Button>
				{/snippet}
				{#if settings.rewards.length === 0}
					<p class="bg-idle text-ink-soft rounded-[var(--r-item)] px-3 py-3 text-sm">
						{t('no_rewards_yet')}
					</p>
				{:else}
					<Card rows>
						{#each settings.rewards as reward (reward.id)}
							<Row title={reward.title} meta={who(reward)} onclick={() => (panel = { reward })}>
								{#snippet lead()}
									<span class="bg-idle text-ink-soft grid size-9 place-items-center rounded-full"
										><Gift class="size-[18px]" aria-hidden="true" /></span
									>
								{/snippet}
								{#snippet trail()}
									<PointsPill points={reward.points} />
									<ChevronRight class="text-ink-soft size-3.5" aria-hidden="true" />
								{/snippet}
							</Row>
						{/each}
					</Card>
				{/if}
			</Section>

			<Section label={t('points_per_chore')} count={chores.length}>
				<Card rows>
					{#each chores as chore (chore.id)}
						<div class="flex min-h-12 flex-wrap items-center gap-x-3 px-3 py-1.5">
							<label
								for="points-{chore.id}"
								class="min-w-0 flex-1 truncate text-[0.9375rem] font-semibold">{chore.title}</label
							>
							<div class="relative w-30">
								<Input
									id="points-{chore.id}"
									value={chore.points ? String(chore.points) : ''}
									inputmode="numeric"
									maxlength={4}
									class="pe-16 tabular-nums"
									{...fieldAria(
										refused === chore.id ? 'chores:field_points_range' : undefined,
										`points-${chore.id}`,
									)}
									onchange={(e) => savePoints(chore, e.currentTarget)}
								/>
								<span
									class="text-ink-soft pointer-events-none absolute inset-y-0 end-3 grid items-center text-sm font-semibold"
									>{t('points_unit')}</span
								>
							</div>
							{#if refused === chore.id}
								<div class="w-full text-end">
									<FieldError
										for="points-{chore.id}"
										error="chores:field_points_range"
										params={{ min: 0, max: MAX_CHORE_POINTS }}
									/>
								</div>
							{/if}
						</div>
					{/each}
					<p class="text-ink-soft px-3 pt-1 pb-3 text-[0.8125rem]">{t('points_per_chore_hint')}</p>
				</Card>
			</Section>

			<Section label={t('approving')}>
				<Card rows>
					<Row
						title={t('who_approves')}
						meta={approverNames(settings.approvers) || t('who_approves_hint')}
						onclick={() => openPath('/settings/roles')}
					>
						{#snippet lead()}
							<span class="bg-idle text-ink-soft grid size-9 place-items-center rounded-full"
								><ShieldCheck class="size-[18px]" aria-hidden="true" /></span
							>
						{/snippet}
						{#snippet trail()}<span class="text-info text-sm font-semibold">{t('roles')}</span
							>{/snippet}
					</Row>
					<Row
						title={t('approve_telegram')}
						meta={t('approve_telegram_hint')}
						onclick={() => openPath('/settings/notifications')}
					>
						{#snippet lead()}
							<span class="bg-idle text-ink-soft grid size-9 place-items-center rounded-full"
								><Send class="size-[18px]" aria-hidden="true" /></span
							>
						{/snippet}
						{#snippet trail()}<span class="text-info text-sm font-semibold"
								>{t('notifications')}</span
							>{/snippet}
					</Row>
				</Card>
			</Section>
		{:else if failed}
			<p class="text-attention font-semibold" role="alert">{t('error')}</p>
		{/if}
	</div>
</Page>

<RewardPanel
	open={panel !== null}
	reward={panel?.reward ?? null}
	onclose={() => (panel = null)}
	onsaved={() => {
		panel = null;
		void load();
	}}
/>
