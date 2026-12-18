<script lang="ts">
	import { Button } from '@famos/ui/button';
	import {
		FIELD_REASON,
		FieldError,
		focusFirstInvalid,
		Notice,
		Card,
		Row,
		Section,
		Segmented,
		SettingRow,
		Step,
		Steps,
	} from '@famos/ui/famos';
	import { copyText } from '@famos/ui/clipboard';
	import { Input } from '@famos/ui/input';
	import { ChevronLeft, ChevronRight, Check, Copy, KeyRound, Link, Plug } from '@lucide/svelte';
	import { untrack } from 'svelte';
	import { api } from '#lib/api.js';
	import { type ActionFailure, runAction } from '#lib/run-action.js';
	import { family } from '#lib/family.svelte.js';
	import { t, tDynamic } from '#lib/i18n.svelte.js';
	import { toasts } from '#lib/toast.svelte.js';
	import { isLoopbackAddress } from '../devices/screen-address.js';
	import AgentGrants from '#lib/agent-grants/AgentGrants.svelte';
	import {
		type AgentLevel,
		cleanGrants,
		daysFor,
		type GrantArea,
		opensSomething,
		scopeOf,
	} from '#lib/agent-grants/agent-grants.js';
	import { APP_KINDS, type AppKind, appSettings, mcpAddress } from './app-settings.js';
	import { signinBodyKey } from './oauth-settings.js';

	/**
	 * "Connect an AI app" (guided steps, a page of its own): turn AI apps on (once, for the whole
	 * family; an admin), create a key for the app and choose what it may do, copy the settings
	 * into the app. The key is shown only in the last step, once.
	 */
	let {
		enabled,
		oauth,
		canCreateClients,
		isAdmin,
		onenable,
		onclose,
		onchanged,
	}: {
		/** Whether AI apps may connect for the family. */
		enabled: boolean;
		/** Signing in with a family account: null until read. */
		oauth: { active: boolean; mcpUrl: string | null; allowPlainHttp: boolean } | null;
		/** Setting up an app that signs in shows a secret once, so it needs a password sign-in. */
		canCreateClients: boolean;
		isAdmin: boolean;
		/** Turns AI apps on; true when it worked. */
		onenable: () => Promise<boolean>;
		/** Done or cancelled: back to the list. */
		onclose: () => void;
		/** A key was created: the page reloads its list. */
		onchanged: () => void;
	} = $props();

	/** Which way to connect; the question comes first only when there is more than one way. */
	let choice = $state<'key' | 'signin' | 'ha' | null>('key');
	let haAddress = $state('');
	let haMade = $state<{ clientId: string; secret: string; mcpUrl: string | null } | null>(null);
	let step = $state(1);
	let name = $state('');
	let grants = $state<Record<string, AgentLevel>>({});
	let areas = $state<GrantArea[]>([]);
	const DAY_OPTIONS = [30, 90, 180, 365] as const;
	const dayOptions = $derived(daysFor(DAY_OPTIONS, grants, areas));
	let days = $state(90);
	// A key that may arm the alarm lasts a short time: the choice follows what is allowed.
	$effect(() => {
		if (!dayOptions.includes(days)) days = dayOptions[dayOptions.length - 1] ?? 30;
	});
	let made = $state<{ name: string; secret: string } | null>(null);
	let kind = $state<AppKind>('claude-desktop');
	let copied = $state<'key' | 'settings' | 'secret' | 'client' | 'address' | null>(null);
	let error = $state<string | null>(null);
	const showError = (failure: ActionFailure) => (error = failure.message);
	let busy = $state(false);
	// The name's reason shows from the first refused Create on, and goes once it is typed.
	let tried = $state(false);
	const nameError = $derived(tried && !name.trim() ? FIELD_REASON.name : undefined);
	const grantsError = $derived(tried && !opensSomething(grants) ? t('mcp_grants_none') : null);

	const address = $derived(mcpAddress(family.familyAddress));
	const onlyHere = $derived(isLoopbackAddress(address));
	const settings = $derived(appSettings(kind, address, made?.secret ?? null));

	// The flow starts where it can: the first step is done when AI apps are already on, and the
	// question of how to connect comes first only when apps may also sign in.
	untrack(() => {
		choice = oauth?.active ? null : 'key';
		step = enabled ? 2 : 1;
	});

	/** The steps of a way start at their first open one: the key's second when AI apps are on already. */
	function pick(next: 'key' | 'signin' | 'ha') {
		choice = next;
		step = next === 'key' && enabled ? 2 : 1;
	}

	$effect(() => {
		void api.GET('/api/v1/mcp/areas').then(({ data }) => {
			areas = (data?.areas ?? []) as GrantArea[];
		});
	});

	async function turnOn() {
		error = null;
		busy = true;
		try {
			if (await onenable()) step = 2;
			else error = t('error_generic');
		} finally {
			busy = false;
		}
	}

	async function create(event: SubmitEvent) {
		event.preventDefault();
		tried = true;
		if (!name.trim() || !opensSomething(grants)) {
			void focusFirstInvalid(event.currentTarget);
			return;
		}
		error = null;
		busy = true;
		const chosen = cleanGrants(grants);
		const result = await runAction(
			api.POST('/api/v1/mcp/tokens', {
				body: { name, scope: scopeOf(chosen), grants: chosen, expiresInDays: days },
			}),
			{ onError: showError },
		);
		if (result.ok) {
			made = { name, secret: result.data.secret };
			step = 3;
			onchanged();
		}
		busy = false;
	}

	async function setUpHomeAssistant(event: SubmitEvent) {
		event.preventDefault();
		error = null;
		busy = true;
		const address = haAddress.trim();
		const result = await runAction(
			api.POST('/api/v1/mcp/oauth-clients', {
				body: { preset: 'ha', ...(address && { homeAssistantUrl: address }) },
			}),
			{ onError: showError },
		);
		if (result.ok) {
			haMade = {
				clientId: result.data.client.clientId,
				secret: result.data.clientSecret,
				mcpUrl: result.data.mcpUrl,
			};
			step = 2;
			onchanged();
		}
		busy = false;
	}

	async function copy(text: string, what: NonNullable<typeof copied>) {
		if (await copyText(text)) copied = what;
		else toasts.show(t('mcp_copy_by_hand'));
	}
</script>

{#snippet copyButton(text: string, what: NonNullable<typeof copied>)}
	<Button size="sm" variant="secondary" onclick={() => copy(text, what)}>
		{#if copied === what}<Check class="size-4" aria-hidden="true" />{:else}<Copy
				class="size-4"
				aria-hidden="true"
			/>{/if}
		{copied === what ? t('mcp_copied') : t('mcp_copy')}
	</Button>
{/snippet}

{#snippet copyField(label: string, text: string, what: NonNullable<typeof copied>, testid: string)}
	<div class="grid gap-1.5">
		<span class="text-sm font-semibold">{label}</span>
		<div class="flex flex-wrap items-center gap-2">
			<code
				class="bg-idle min-w-0 flex-1 rounded-[var(--r-ctl)] px-3 py-2 text-sm break-all"
				data-testid={testid}>{text}</code
			>
			{@render copyButton(text, what)}
		</div>
	</div>
{/snippet}

<div class="grid gap-6" data-testid="connect-app">
	{#if choice === null}
		<Section label={t('mcp_which_title')}>
			<Card rows>
				<Row
					title={t('mcp_choice_key')}
					meta={t('mcp_choice_key_hint')}
					wrap
					onclick={() => pick('key')}
				>
					{#snippet lead()}<span class="disc"><KeyRound aria-hidden="true" /></span>{/snippet}
					{#snippet trail()}<ChevronRight class="size-4" aria-hidden="true" />{/snippet}
				</Row>
				<Row
					title={t('mcp_choice_signin')}
					meta={t('mcp_choice_signin_hint')}
					wrap
					onclick={() => pick('signin')}
				>
					{#snippet lead()}<span class="disc"><Link aria-hidden="true" /></span>{/snippet}
					{#snippet trail()}<ChevronRight class="size-4" aria-hidden="true" />{/snippet}
				</Row>
				{#if canCreateClients}
					<Row
						title={t('mcp_choice_ha')}
						meta={t('mcp_choice_ha_hint')}
						wrap
						onclick={() => pick('ha')}
					>
						{#snippet lead()}<span class="disc"><Plug aria-hidden="true" /></span>{/snippet}
						{#snippet trail()}<ChevronRight class="size-4" aria-hidden="true" />{/snippet}
					</Row>
				{/if}
			</Card>
		</Section>
	{:else if oauth?.active && !(choice === 'ha' && haMade) && !(choice === 'key' && made)}
		<div>
			<Button variant="ghost" size="sm" onclick={() => (choice = null)}
				><ChevronLeft class="size-4" aria-hidden="true" />{t('mcp_which_title')}</Button
			>
		</div>
	{/if}

	{#if choice === 'signin'}
		<div class="grid gap-4" data-testid="signin-address">
			<Section label={t('mcp_signin_page_title')}>
				<Card pad class="grid gap-4">
					<p class="text-ink-soft text-sm">
						{t(oauth ? signinBodyKey(oauth) : 'mcp_signin_page_body')}
					</p>
					{@render copyField(t('mcp_endpoint'), oauth?.mcpUrl ?? address, 'address', 'signin-url')}
					{#if onlyHere && !oauth?.mcpUrl}
						<small class="text-ink-soft text-[0.8125rem] leading-snug"
							>{t('address_only_here')}</small
						>
					{/if}
				</Card>
			</Section>
			<div><Button variant="primary" onclick={onclose}>{t('mcp_done')}</Button></div>
		</div>
	{:else if choice === 'ha'}
		<Steps current={step} label={t('mcp_choice_ha')} doneLabel={t('steps_done')}>
			<Step n={1} title={t('mcp_ha_step_set')} summary={haMade ? t('mcp_choice_ha') : undefined}>
				<p class="text-ink-soft text-sm">{t('mcp_ha_step_set_body')}</p>
				<form class="grid gap-4" onsubmit={setUpHomeAssistant}>
					<Card rows>
						<SettingRow
							label={t('mcp_ha_address')}
							for="ha-address"
							hint={t('mcp_ha_address_hint')}
						>
							{#snippet control()}
								<Input
									id="ha-address"
									bind:value={haAddress}
									type="url"
									maxlength={2000}
									placeholder="http://homeassistant.local:8123"
								/>
							{/snippet}
						</SettingRow>
					</Card>
					{#if error}<p class="text-attention text-sm font-semibold" role="alert">{error}</p>{/if}
					<div class="flex flex-wrap gap-2">
						<Button type="submit" variant="primary" disabled={busy}>{t('mcp_ha_create')}</Button>
						<Button variant="ghost" onclick={onclose}>{t('cancel')}</Button>
					</div>
				</form>
			</Step>
			<Step n={2} title={t('mcp_ha_step_paste')}>
				{#if haMade}
					<div class="grid gap-4" data-testid="ha-credentials">
						<Notice tone="warn">{t('mcp_ha_secret_once')}</Notice>
						<Card pad class="grid gap-4">
							{@render copyField(t('mcp_ha_client_id'), haMade.clientId, 'client', 'ha-client-id')}
							{@render copyField(
								t('mcp_ha_client_secret'),
								haMade.secret,
								'secret',
								'ha-client-secret',
							)}
							{@render copyField(
								t('mcp_endpoint'),
								haMade.mcpUrl ?? address,
								'address',
								'ha-address-out',
							)}
						</Card>
						<p class="text-ink-soft text-sm">{t('mcp_ha_where')}</p>
					</div>
				{/if}
				<div><Button variant="primary" onclick={onclose}>{t('mcp_done')}</Button></div>
			</Step>
		</Steps>
	{:else if choice === 'key'}
		<Steps current={step} label={t('mcp_add')} doneLabel={t('steps_done')}>
			<Step n={1} title={t('mcp_step_on')} summary={t('mcp_step_on_summary')}>
				<p class="text-ink-soft max-w-prose text-sm">{t('mcp_step_on_body')}</p>
				{#if error}<p class="text-attention text-sm font-semibold" role="alert">{error}</p>{/if}
				<div>
					{#if isAdmin}
						<Button variant="primary" disabled={busy} onclick={turnOn}>{t('mcp_turn_on')}</Button>
					{:else}
						<Notice tone="warn">{t('mcp_off')}</Notice>
					{/if}
				</div>
			</Step>

			<Step n={2} title={t('mcp_step_key')} summary={made?.name}>
				<p class="text-ink-soft max-w-prose text-sm">{t('mcp_step_key_body')}</p>
				<form class="grid gap-6" onsubmit={create} novalidate>
					<Card rows>
						<SettingRow label={t('mcp_name')} for="mcp-name" hint={t('mcp_name_hint')}>
							{#snippet control()}
								<Input
									id="mcp-name"
									bind:value={name}
									required
									maxlength={60}
									placeholder={t('mcp_name_placeholder')}
									aria-describedby={nameError ? 'mcp-name-error' : undefined}
									aria-invalid={nameError ? 'true' : undefined}
								/>
								<FieldError for="mcp-name" error={nameError} />
							{/snippet}
						</SettingRow>
						<SettingRow
							label={t('mcp_expiry')}
							hint={dayOptions.length < DAY_OPTIONS.length ? t('mcp_expiry_short') : undefined}
						>
							{#snippet control()}
								<Segmented
									label={t('mcp_expiry')}
									size="sm"
									grow
									value={String(days)}
									onchange={(v) => (days = Number(v))}
									options={DAY_OPTIONS.map((option) => ({
										value: String(option),
										label: t('mcp_expiry_days', { count: option }),
										disabled: !dayOptions.includes(option),
									}))}
								/>
							{/snippet}
						</SettingRow>
					</Card>
					<AgentGrants {areas} bind:grants error={grantsError} />
					{#if error}<p class="text-attention text-sm font-semibold" role="alert">{error}</p>{/if}
					<div class="flex flex-wrap gap-2">
						<Button type="submit" variant="primary" disabled={busy}>{t('mcp_create')}</Button>
						<Button variant="ghost" onclick={onclose}>{t('cancel')}</Button>
					</div>
				</form>
			</Step>

			<Step n={3} title={t('mcp_step_copy')}>
				{#if made}
					<div class="grid gap-3" data-testid="mcp-secret-box">
						<Notice tone="warn">{t('mcp_secret_once')}</Notice>
						<Card pad>
							{@render copyField(t('mcp_key_label'), made.secret, 'key', 'mcp-secret')}
						</Card>
					</div>
				{/if}
				<Section label={t('mcp_which_app')}>
					<Card pad class="grid gap-3">
						<Segmented
							label={t('mcp_which_app')}
							size="sm"
							grow
							value={kind}
							onchange={(v) => {
								kind = v as AppKind;
								copied = copied === 'settings' ? null : copied;
							}}
							options={APP_KINDS.map((k) => ({
								value: k,
								label: tDynamic(`app:mcp_kind_${k.replace('-', '_')}`),
							}))}
						/>
						<p class="text-ink-soft text-sm">
							{tDynamic(`app:mcp_kind_${kind.replace('-', '_')}_how`)}
						</p>
						<pre
							class="bg-idle rounded-[var(--r-ctl)] px-3 py-2 text-xs [overflow-wrap:anywhere] whitespace-pre-wrap"
							data-testid="mcp-settings">{settings}</pre>
						<div>{@render copyButton(settings, 'settings')}</div>
						<p class="text-ink-soft text-[0.8125rem]">
							{t('mcp_endpoint')}:
							<code class="break-all" data-testid="mcp-endpoint">{address}</code>
						</p>
						{#if onlyHere}
							<p class="text-ink-soft text-[0.8125rem] leading-snug">{t('address_only_here')}</p>
						{/if}
					</Card>
				</Section>
				<div><Button variant="primary" onclick={onclose}>{t('mcp_done')}</Button></div>
			</Step>
		</Steps>
	{/if}
</div>

<style>
	.disc {
		display: grid;
		place-items: center;
		width: 36px;
		height: 36px;
		border-radius: 999px;
		background: var(--idle);
	}
	.disc :global(svg) {
		width: 18px;
		height: 18px;
	}
</style>
