<script lang="ts">
	import { goto } from '$app/navigation';
	import { Button } from '@famos/ui/button';
	import { Notice, Page, PageHeader } from '@famos/ui/famos';
	import { ChevronLeft } from '@lucide/svelte';
	import { api } from '#lib/api.js';
	import { t } from '#lib/i18n.svelte.js';
	import { session } from '#lib/session.svelte.js';
	import ConnectFlow from '../ConnectFlow.svelte';

	/** Connecting an AI app is a page of its own: what the app may do needs the room. */
	let enabled = $state<boolean | null>(null);
	let oauth = $state<{ active: boolean; mcpUrl: string | null; allowPlainHttp: boolean } | null>(
		null,
	);
	let loaded = $state(false);
	const isAdmin = $derived(session.can('core.ai.manage'));
	const mayCreate = $derived(session.me?.fullSignIn === true);
	const usable = $derived(enabled === true || (enabled === false && isAdmin));

	$effect(() => {
		void Promise.all([api.GET('/api/v1/mcp/settings'), api.GET('/api/v1/mcp/oauth')]).then(
			([settings, status]) => {
				enabled = settings.data?.enabled ?? false;
				oauth = status.data ?? null;
				loaded = true;
			},
		);
	});

	const back = () => void goto('/settings/connected-apps');

	async function enable(): Promise<boolean> {
		const result = await api.POST('/api/v1/actions/core.setMcpEnabled', {
			body: { enabled: true },
		});
		if (result.error) return false;
		enabled = true;
		return true;
	}
</script>

<Page template="settings">
	<div class="mb-2 hidden lg:block">
		<Button variant="ghost" size="sm" href="/settings/connected-apps"
			><ChevronLeft class="size-4" aria-hidden="true" />{t('nav_connected_apps')}</Button
		>
	</div>
	<PageHeader title={t('mcp_add')} subtitle={t('mcp_connect_intro')} />
	{#if loaded}
		{#if !mayCreate}
			<Notice tone="info">{t('sign_in_password_for_keys')}</Notice>
		{:else if !usable}
			<Notice tone="warn">{t('mcp_off')}</Notice>
		{:else}
			<ConnectFlow
				enabled={enabled === true}
				{oauth}
				canCreateClients={mayCreate}
				{isAdmin}
				onenable={enable}
				onclose={back}
				onchanged={() => {}}
			/>
		{/if}
	{/if}
</Page>
