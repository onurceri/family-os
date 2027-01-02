<script lang="ts" module>
	import type { AgentLevel } from '#lib/agent-grants/agent-grants.js';

	export interface AgentKey {
		id: string;
		name: string;
		scope: 'read' | 'read_write';
		grants: Record<string, AgentLevel> | null;
		expiresAt: number | null;
		lastUsedAt: number | null;
		createdAt: number;
		revokedAt: number | null;
		signedIn: boolean;
	}
</script>

<script lang="ts">
	import {
		Card,
		ConfirmButton,
		DetailRows,
		Notice,
		Pill,
		Row,
		Section,
		SidePanel,
	} from '@famos/ui/famos';
	import { dateTimeFormat } from '#lib/format.svelte.js';
	import { t } from '#lib/i18n.svelte.js';
	import { type GrantArea, grantEntries } from '#lib/agent-grants/agent-grants.js';
	import { grantName, levelName } from '#lib/agent-grants/names.js';

	/** One AI app's key: what it may do, area by area, how long it lasts, and Revoke. */
	let {
		key,
		areas,
		onclose,
		onrevoke,
	}: {
		key: AgentKey | null;
		areas: GrantArea[];
		onclose: () => void;
		onrevoke: (id: string) => Promise<void>;
	} = $props();

	const when = (ms: number) => dateTimeFormat({ dateStyle: 'medium' }).format(ms);
	const live = $derived(
		key !== null &&
			key.revokedAt === null &&
			(key.expiresAt === null || key.expiresAt > Date.now()),
	);
	const entries = $derived(key?.grants ? grantEntries(key.grants) : []);
	const tone = (level: AgentLevel) => (level === 'direct' ? 'sun' : 'default');
</script>

{#snippet revokeButton()}
	{#if key}
		<ConfirmButton
			label={t('mcp_revoke')}
			confirmLabel={t('mcp_revoke_confirm')}
			onconfirm={async () => {
				await onrevoke(key.id);
				onclose();
			}}
		/>
	{/if}
{/snippet}

<SidePanel
	open={key !== null}
	title={key?.name ?? ''}
	closeLabel={t('side_panel_close')}
	cancelLabel={t('devices_close')}
	{onclose}
	danger={live ? revokeButton : undefined}
>
	{#if key}
		<div class="grid gap-6" data-testid="key-panel">
			{#if !live}
				<Notice tone="info"
					>{key.revokedAt !== null ? t('mcp_key_revoked_note') : t('mcp_key_expired_note')}</Notice
				>
			{/if}
			<DetailRows
				rows={[
					{
						label: t('mcp_key_valid_until'),
						value: key.signedIn
							? t('mcp_ends_unused')
							: key.expiresAt
								? when(key.expiresAt)
								: t('apps_expiry_never'),
					},
					{
						label: t('mcp_key_last_used'),
						value: key.lastUsedAt ? when(key.lastUsedAt) : t('mcp_never_used'),
					},
					{ label: t('mcp_key_made'), value: when(key.createdAt) },
				]}
			/>
			<Section label={t('mcp_key_may')}>
				{#if key.grants === null}
					<Card rows>
						<Row title={t('mcp_key_every_area')} meta={t('mcp_key_every_area_hint')}>
							{#snippet trail()}<Pill>{levelName(key.scope === 'read' ? 'read' : 'propose')}</Pill
								>{/snippet}
						</Row>
					</Card>
				{:else}
					<Card rows>
						{#each entries as entry (entry.key)}
							<Row title={grantName(entry.key, areas)}>
								{#snippet trail()}<Pill tone={tone(entry.level)}>{levelName(entry.level)}</Pill
									>{/snippet}
							</Row>
						{/each}
					</Card>
					<p class="text-ink-soft text-sm">{t('mcp_key_rest_off')}</p>
				{/if}
			</Section>
			<p class="text-ink-soft text-sm">{t('mcp_key_change_hint')}</p>
		</div>
	{/if}
</SidePanel>
