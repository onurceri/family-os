<script lang="ts">
	import { Button } from '@famos/ui/button';
	import {
		Dialog,
		editLabel,
		focusFirstInvalid,
		type MenuItem,
		openPath,
		PageHeader,
		RecordHeader,
		RecordMenu,
		removeLabels,
		SidePanel,
	} from '@famos/ui/famos';
	import Slot from '@famos/ui/slot';
	import { Archive, Pencil, Zap } from '@lucide/svelte';
	import {
		HOME_AUDIENCE,
		type Home,
		SERVICE_KIND,
		type Service,
		serviceUrl,
	} from '../contract/index.js';
	import { archiveService, loadHome, loadService, type Outcome, updateService } from './data.js';
	import {
		emptyService,
		fromService,
		type ServiceFormValue,
		toServiceFields,
		validateService,
	} from './form.js';
	import HomesShell from './HomesShell.svelte';
	import { useHome } from './i18n.js';
	import ServiceForm from './ServiceForm.svelte';

	/**
	 * One utility or subscription (`/home/services/:id`): provider, account and billing day, then
	 * what needs doing (a contract ending, say), its papers (bills, contracts) and its costs.
	 */
	let { params }: { params: Record<string, string> } = $props();
	const { app, t } = useHome();

	const serviceId = $derived(params.id ?? '');
	let service = $state<Service | null>(null);
	let home = $state<Home | null>(null);
	let missing = $state(false);
	let loadError = $state(false);
	// The record being archived: its own change event must not read it again (it is gone).
	let leaving: string | null = null;
	async function load() {
		// A slower answer for the record chosen before must not replace this one.
		const id = serviceId;
		if (id === leaving) return;
		leaving = null;
		try {
			const loaded = await loadService(id);
			const loadedHome = await loadHome(loaded.homeId).catch(() => null);
			if (id !== serviceId) return;
			service = loaded;
			home = loadedHome;
			missing = false;
			loadError = false;
		} catch (error) {
			if (id !== serviceId) return;
			service = null;
			const status = (error as { status?: number }).status;
			missing = status === 404 || status === 400;
			loadError = !missing;
		}
	}
	$effect(() => {
		void serviceId;
		void load();
		return app.onEvent('home.', () => void load());
	});

	// Also for people who may only suggest a change: theirs waits for approval.
	const mayEdit = $derived(app.access('home.updateService') !== 'no');
	// "Suggest a change" when the change would wait for approval.
	const editText = $derived(editLabel(app, 'home.updateService', t('edit')));
	const mayArchive = $derived(app.access('home.archiveService') !== 'no');
	// "Suggest removing" when archiving would wait for approval.
	const archiveText = (label: string) =>
		removeLabels(
			app,
			'home.archiveService',
			{ label, confirmLabel: '' },
			service ? { id: service.id } : undefined,
		).label;
	const report = (outcome: Outcome, message: string) => {
		if (outcome === 'drafted') app.sentForApproval();
		else app.toast(message);
	};

	// Editing: a panel (a sheet on phones), reflected as `?edit=1`.
	const editing = $derived(mayEdit && app.query().get('edit') === '1');
	const setEditing = (on: boolean) => app.setQuery({ edit: on ? '1' : null }, { replace: !on });
	let form = $state<ServiceFormValue>(emptyService());
	let baseline = $state('');
	let showErrors = $state(false);
	let busy = $state(false);
	let formEl = $state<HTMLFormElement>();
	let formReady = false;
	const errors = $derived(showErrors ? validateService(form) : {});
	const dirty = $derived(editing && JSON.stringify(form) !== baseline);
	$effect(() => {
		if (!editing) {
			formReady = false;
			return;
		}
		if (formReady || !service) return;
		form = fromService(service);
		baseline = JSON.stringify(form);
		showErrors = false;
		formReady = true;
	});
	async function save(event: SubmitEvent) {
		event.preventDefault();
		showErrors = true;
		if (!service || Object.keys(validateService(form)).length) {
			void focusFirstInvalid(event.currentTarget);
			return;
		}
		busy = true;
		try {
			report(await updateService(service.id, toServiceFields(form)), t('saved'));
			setEditing(false);
			await load();
		} catch {
			app.toast(t('error'));
		} finally {
			busy = false;
		}
	}

	let archiving = $state(false);
	async function archive() {
		archiving = false;
		if (!service) return;
		try {
			leaving = serviceId;
			const outcome = await archiveService(service.id);
			report(outcome, t('service_archived'));
			if (outcome === 'applied') openPath(home ? `/home/${home.id}` : '/home');
			else leaving = null;
		} catch {
			leaving = null;
			app.toast(t('error'));
		}
	}
	const menu = $derived<MenuItem[]>([
		...(mayEdit
			? [{ id: 'edit', label: editText, icon: pencil, onselect: () => setEditing(true) }]
			: []),
		...(mayArchive
			? [
					{
						id: 'archive',
						label: archiveText(t('archive_service')),
						icon: box,
						danger: true,
						onselect: () => (archiving = true),
					},
				]
			: []),
	]);

	const facts = $derived(
		service
			? [
					t(`service_kind_${service.kind}`),
					service.accountNumber ? `${t('field_account_number')} ${service.accountNumber}` : null,
					service.dueDay ? `${t('field_due_day')} ${service.dueDay}` : null,
				]
			: [],
	);
</script>

{#snippet pencil()}<Pencil class="size-4" />{/snippet}
{#snippet box()}<Archive class="size-4" />{/snippet}

{#snippet actionButtons()}
	{#if service}
		{#if mayEdit}
			<Button variant="outline" onclick={() => setEditing(true)}
				><Pencil class="size-4" aria-hidden="true" />{editText}</Button
			>
		{/if}
		{#if menu.length > 0}
			<RecordMenu
				name={service.provider}
				label={t('options_for', { name: service.provider })}
				cancelLabel={t('cancel')}
				items={menu}
			/>
		{/if}
	{/if}
{/snippet}

{#snippet body()}
	{#if loadError}
		<p class="text-attention font-semibold" role="alert">{t('error')}</p>
	{:else if missing}
		<PageHeader title={t('service_not_found')} />
		<a href="/home" class="text-info font-semibold underline underline-offset-4 lg:hidden"
			>{t('back')}</a
		>
	{:else if service}
		<RecordHeader
			name={service.provider}
			recordId={service.id}
			{facts}
			actions={actionButtons}
			back={{ href: home ? `/home/${home.id}` : '/home', label: home?.name ?? t('title') }}
		>
			{#snippet icon()}<Zap />{/snippet}
		</RecordHeader>

		<div class="grid gap-7">
			{#if service.notes}<p class="text-ink-soft max-w-prose break-words">{service.notes}</p>{/if}

			<Slot
				name="record.section"
				props={{
					recordId: service.id,
					recordKind: SERVICE_KIND,
					recordName: service.provider,
					recordUrl: serviceUrl(service.id),
					audience: HOME_AUDIENCE,
				}}
			/>
		</div>
	{/if}
{/snippet}

<HomesShell selectedId={service?.homeId ?? 'pending'} item={body} />

<SidePanel
	approval={app.approval('home.updateService')}
	open={editing}
	title={t('service_form_title')}
	closeLabel={t('close')}
	cancelLabel={t('cancel')}
	saveLabel={t('save')}
	saveDisabled={busy}
	onsave={() => formEl?.requestSubmit()}
	{dirty}
	discard={{
		title: t('discard_title'),
		description: t('discard_hint'),
		keep: t('discard_keep'),
		discard: t('discard_confirm'),
	}}
	onclose={() => setEditing(false)}
>
	<form bind:this={formEl} onsubmit={save} aria-label={t('service_form_title')}>
		<ServiceForm bind:value={form} {errors} idPrefix="edit-service" />
	</form>
</SidePanel>

<Dialog
	open={archiving}
	title={t('archive_title', { name: service?.provider ?? '' })}
	description={t('archive_service_hint')}
	onclose={() => (archiving = false)}
>
	{#snippet actions()}
		<Button variant="ghost" data-autofocus onclick={() => (archiving = false)}>{t('cancel')}</Button
		>
		<Button variant="danger" data-armed="true" onclick={archive}
			>{archiveText(t('archive_do'))}</Button
		>
	{/snippet}
</Dialog>
