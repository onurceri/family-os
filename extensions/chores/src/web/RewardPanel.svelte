<script lang="ts">
	import {
		ConfirmButton,
		FieldError,
		type FieldErrors,
		fieldAria,
		focusFirstInvalid,
		FIELD_REASON,
		MemberChips,
		SidePanel,
	} from '@famos/ui/famos';
	import { Input } from '@famos/ui/input';
	import { Label } from '@famos/ui/label';
	import { Textarea } from '@famos/ui/textarea';
	import { MAX_REWARD_POINTS, type Reward, RewardDetailsSchema } from '../contract/index.js';
	import { archiveReward, createReward, updateReward } from './data.js';
	import { useChores } from './i18n.js';

	/** A reward: what it is, what it costs, whom it is for, and an optional note. */
	let {
		open,
		reward,
		onclose,
		onsaved,
	}: {
		open: boolean;
		reward: Reward | null;
		onclose: () => void;
		onsaved: () => void;
	} = $props();
	const { app, t } = useChores();

	let title = $state('');
	let points = $state('');
	let memberIds = $state<string[]>([]);
	let notes = $state('');
	let showErrors = $state(false);
	let saving = $state(false);
	let formEl = $state<HTMLFormElement>();
	$effect(() => {
		if (!open) return;
		title = reward?.title ?? '';
		points = reward ? String(reward.points) : '';
		memberIds = [...(reward?.memberIds ?? [])];
		notes = reward?.notes ?? '';
		showErrors = false;
	});

	const details = $derived({
		title,
		points: Number(points),
		memberIds,
		notes: notes.trim() || null,
	});
	const errors = $derived.by<FieldErrors>(() => {
		if (!showErrors) return {};
		const e: FieldErrors = {};
		if (!title.trim()) e.title = FIELD_REASON.title;
		if (
			!Number.isInteger(details.points) ||
			details.points < 1 ||
			details.points > MAX_REWARD_POINTS
		)
			e.points = 'chores:field_points_range';
		if (!RewardDetailsSchema.safeParse(details).success && !e.title && !e.points)
			e.title = FIELD_REASON.check;
		return e;
	});

	async function save(event: SubmitEvent) {
		event.preventDefault();
		showErrors = true;
		if (!title.trim() || !RewardDetailsSchema.safeParse(details).success) {
			void focusFirstInvalid(event.currentTarget);
			return;
		}
		saving = true;
		try {
			if (reward) await updateReward(reward.id, { ...details, notes: details.notes });
			else await createReward(details);
			app.toast(t('saved'));
			onsaved();
		} catch {
			app.toast(t('error'));
		} finally {
			saving = false;
		}
	}
	async function remove() {
		if (!reward) return;
		try {
			await archiveReward(reward.id);
			app.toast(t('reward_removed'));
			onsaved();
		} catch {
			app.toast(t('error'));
		}
	}
</script>

{#snippet removeButton()}
	{#if reward}
		<ConfirmButton label={t('remove')} confirmLabel={t('remove_confirm')} onconfirm={remove} />
	{/if}
{/snippet}

<SidePanel
	{open}
	title={t('reward_title')}
	{onclose}
	closeLabel={t('close')}
	cancelLabel={t('cancel')}
	saveLabel={t('save')}
	saveDisabled={saving}
	onsave={() => formEl?.requestSubmit()}
	danger={reward ? removeButton : undefined}
>
	<form bind:this={formEl} onsubmit={save} class="grid gap-[18px]" novalidate>
		<div class="grid gap-1.5">
			<Label for="reward-title">{t('reward_field')}</Label>
			<Input
				id="reward-title"
				bind:value={title}
				maxlength={60}
				autocomplete="off"
				{...fieldAria(errors.title, 'reward-title')}
			/>
			<FieldError for="reward-title" error={errors.title} />
		</div>
		<div class="grid gap-1.5">
			<Label for="reward-points">{t('reward_costs')}</Label>
			<div class="relative w-40">
				<Input
					id="reward-points"
					bind:value={points}
					inputmode="numeric"
					maxlength={5}
					class="pe-16 tabular-nums"
					{...fieldAria(errors.points, 'reward-points')}
				/>
				<span
					class="text-ink-soft pointer-events-none absolute inset-y-0 end-3 grid items-center text-sm font-semibold"
					>{t('points_unit')}</span
				>
			</div>
			<FieldError
				for="reward-points"
				error={errors.points}
				params={{ min: 1, max: MAX_REWARD_POINTS }}
			/>
		</div>
		<fieldset class="grid gap-2">
			<legend class="mb-1.5 text-sm font-medium"
				>{t('reward_for')} <span class="text-ink-soft font-normal">{t('optional')}</span></legend
			>
			<MemberChips members={app.members()} bind:selected={memberIds} multiple />
			<small class="text-ink-soft text-[0.8125rem]">{t('reward_for_hint')}</small>
		</fieldset>
		<div class="grid gap-1.5">
			<Label for="reward-notes"
				>{t('field_notes')} <span class="text-ink-soft font-normal">{t('optional')}</span></Label
			>
			<Textarea
				id="reward-notes"
				bind:value={notes}
				maxlength={500}
				rows={3}
				placeholder={t('reward_notes_placeholder')}
				class="border-input focus-visible:border-ring focus-visible:ring-ring/50 w-full rounded-md border bg-transparent px-2.5 py-2 text-base outline-none focus-visible:ring-3 md:text-sm"
			></Textarea>
		</div>
	</form>
</SidePanel>
