<script lang="ts">
	import { addDays, daysBetween, todayIn } from '@famos/time';
	import { TodayRow } from '@famos/ui/famos';
	import type { SlotProps } from '@famos/ui/slots';
	import { useNow } from '@famos/ui/now';
	import type { Task } from '../contract/index.js';
	import { completionOf } from './completion.js';
	import { completeTask, loadTasks, reopenTask, saveTask } from './data.js';
	import { urgency } from './format.js';
	import { useLists } from './i18n.js';
	import { taskFormFrom, taskInputFrom } from './task-form.js';

	/**
	 * Today, Needs you: tasks that are late and are this person's (or anyone's), with "Tomorrow"
	 * and "Done" inline. It renders only rows; the page owns the card.
	 */
	let { size, report }: SlotProps['dashboard.card'] = $props();
	const { app, t } = useLists();
	const mayTick = $derived(app.access('lists.completeTask') !== 'no');
	const clock = useNow();
	const now = $derived(clock.current);
	const today = $derived(todayIn(app.timeZone(), now));

	let tasks = $state<Task[]>([]);
	let loaded = $state(false);
	let busy = $state<Record<string, true>>({});
	async function load() {
		try {
			tasks = await loadTasks();
		} catch {
			tasks = [];
		} finally {
			loaded = true;
		}
	}
	$effect(() => {
		void app.offline();
		void load();
		return app.onEvent('lists.task.', () => void load());
	});

	const late = $derived.by(() => {
		const meId = app.me()?.id;
		return tasks
			.filter(
				(task) =>
					task.doneAt === null &&
					urgency(task, today, app.weekStart()) === 'overdue' &&
					(task.assigneeId === meId || task.assigneeId === null),
			)
			.toSorted((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''));
	});
	const shown = $derived(late.slice(0, 5));
	// Reports only once loaded: the page waits for the first report.
	$effect(() => {
		if (loaded) report({ count: late.length, quietKey: '', urgent: late.length });
	});

	const daysLate = (task: Task) => Math.max(1, daysBetween(task.dueDate ?? today, today));
	const metaOf = (task: Task) =>
		[
			t('overdue_days', { count: daysLate(task) }),
			app.members().find((m) => m.id === task.assigneeId)?.displayName ?? t('anyone'),
		].join(' · ');

	async function done(task: Task) {
		busy[task.id] = true;
		try {
			const done = completionOf(
				await completeTask(app, task, t('label_complete', { title: task.title })),
			);
			if (done.kind === 'queued') app.toast(t('queued_toast'));
			else if (done.kind === 'drafted') app.sentForApproval();
			else if (done.kind === 'already') {
				const name = app.members().find((m) => m.id === done.by)?.displayName;
				app.toast(name ? t('already_done_by', { name }) : t('already_done'));
				await load();
			} else
				app.toast(t('completed'), {
					label: t('undo'),
					run: () =>
						void reopenTask(
							app,
							task.id,
							t('label_reopen', { title: task.title }),
							done.completionId,
						).then(load, () => app.toast(t('undo_failed'))),
				});
		} catch {
			app.toast(t('error'));
		} finally {
			delete busy[task.id];
		}
	}
	async function tomorrow(task: Task) {
		busy[task.id] = true;
		try {
			const form = taskFormFrom(task);
			await saveTask(
				taskInputFrom({ ...form, dueDate: addDays(today, 1) }),
				task.id,
				undefined,
				undefined,
				task.version,
			);
			await load();
		} catch {
			app.toast(t('error'));
		} finally {
			delete busy[task.id];
		}
	}
	// A repeating task moves on by itself; only a one-off task can be put off by a day.
	const canPostpone = (task: Task) =>
		!task.recurrence && !task.rrule && app.access('lists.updateTask') !== 'no';
</script>

{#if size !== 'line'}
	{#each shown as task (task.id)}
		<TodayRow
			variant="needs"
			title={task.title}
			meta={metaOf(task)}
			metaTone="attention"
			check={mayTick ? false : undefined}
			checkLabel={t('mark_done_task', { title: task.title })}
			busy={task.id in busy}
			oncheck={() => done(task)}
		>
			{#snippet trailing()}
				{#if canPostpone(task)}
					<button
						type="button"
						onclick={() => tomorrow(task)}
						disabled={task.id in busy}
						class="text-ink-soft hover:bg-idle focus-visible:ring-ring min-h-11 rounded-lg px-3 text-sm font-bold focus-visible:ring-2 focus-visible:outline-none disabled:opacity-50"
						>{t('due_tomorrow')}</button
					>
				{/if}
				{#if mayTick}
					<button
						type="button"
						onclick={() => done(task)}
						disabled={task.id in busy}
						class="bg-idle text-ink focus-visible:ring-ring min-h-11 rounded-lg px-4 text-sm font-bold focus-visible:ring-2 focus-visible:outline-none disabled:opacity-50"
						>{t('completed')}</button
					>
				{/if}
			{/snippet}
		</TodayRow>
	{/each}
	{#if late.length > shown.length}
		<a
			href="/lists/tasks"
			class="text-ink-soft hover:text-ink block px-4 py-3 text-sm font-semibold"
			>{t('today_more', { count: late.length - shown.length })}</a
		>
	{/if}
{/if}
