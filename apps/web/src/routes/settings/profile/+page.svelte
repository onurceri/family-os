<script lang="ts">
	import {
		BookOpen,
		ChevronRight,
		FileText,
		Info,
		KeyRound,
		LogOut,
		Shield,
		ShieldOff,
	} from '@lucide/svelte';
	import { Button } from '@famos/ui/button';
	import {
		Avatar,
		Card,
		Dialog,
		Notice,
		Page,
		PageHeader,
		Row,
		Section,
		SettingRow,
		SelectField,
	} from '@famos/ui/famos';
	import { api } from '#lib/api.js';
	import { signOut } from '#lib/auth.js';
	import { family } from '#lib/family.svelte.js';
	import { getLanguages, t, tDynamic } from '#lib/i18n.svelte.js';
	import MemberPhoto from '#lib/MemberPhoto.svelte';
	import { REPO } from '#lib/project-links.js';
	import { runAction } from '#lib/run-action.js';
	import { session } from '#lib/session.svelte.js';
	import { toasts } from '#lib/toast.svelte.js';

	/**
	 * Profile & sign-in: who you are, how you sign in, your own
	 * language (saved as you choose it) and signing out.
	 */
	const familyLanguage = $derived(
		getLanguages().find((l) => l.code === family.locale)?.nativeName ?? family.locale,
	);
	const BUILT_IN = ['admin', 'member', 'supervised', 'guest'];
	const role = $derived(
		session.me && BUILT_IN.includes(session.me.roleId)
			? tDynamic(`app:role_${session.me.roleId}`)
			: '',
	);
	/** How you really sign in: the logins you have, not what your role allows. */
	const signsInWith = $derived.by(() => {
		const how = session.me?.signIn;
		if (how?.password && how.pin) return t('members_signin_both');
		if (how?.pin) return t('members_signin_pin_family');
		return t('members_signin_password');
	});
	const external = { target: '_blank', rel: 'noopener noreferrer' } as const;
	const mayManage = $derived(session.can('core.members.manage'));

	/** "My language": empty follows the family. The layout applies it once saved. */
	async function chooseLanguage(code: string) {
		const result = await runAction(
			api.POST('/api/v1/actions/core.setMyLanguage', {
				body: { locale: code === '' ? null : code },
			}),
		);
		if (result.ok) await session.refresh();
	}

	async function logout() {
		try {
			await signOut();
			await session.refresh();
		} catch {
			toasts.show(t('error_generic'));
		}
	}

	let confirmingEverywhere = $state(false);

	/** Ends this member's sessions on every device, this one included. */
	async function logoutEverywhere() {
		confirmingEverywhere = false;
		const result = await runAction(api.POST('/api/v1/core/sessions/end'));
		if (result.ok) await session.refresh();
	}
</script>

{#snippet icon(Icon: typeof Info)}
	<span class="bg-tint text-primary grid size-9 place-items-center rounded-xl">
		<Icon class="size-[18px]" aria-hidden="true" />
	</span>
{/snippet}

{#snippet out()}<ChevronRight class="text-ink-soft size-4" aria-hidden="true" />{/snippet}

<Page template="settings">
	<PageHeader title={t('nav_profile')} subtitle={t('profile_subtitle')} />

	{#if session.me}
		{@const me = session.me}
		<div class="grid gap-7">
			<!-- Who you are, once: the photo is changed where it is shown. -->
			<Card pad>
				<MemberPhoto member={me}>
					<p class="text-lg leading-snug font-bold wrap-anywhere">{me.displayName}</p>
					{#if role || me.about}
						<p class="text-ink-soft text-sm wrap-anywhere">
							{[role, me.about].filter(Boolean).join(' · ')}
						</p>
					{/if}
				</MemberPhoto>
			</Card>

			<Section label={t('profile_language_title')}>
				<Card rows>
					<SettingRow label={t('my_language')} for="my-language" hint={t('my_language_hint')}>
						{#snippet control()}
							<SelectField
								id="my-language"
								value={session.me?.locale ?? ''}
								onchange={(e) => chooseLanguage(e.currentTarget.value)}
							>
								<option value="">{t('my_language_default', { name: familyLanguage })}</option>
								{#each getLanguages() as language (language.code)}
									<option value={language.code} lang={language.code}>{language.nativeName}</option>
								{/each}
							</SelectField>
						{/snippet}
					</SettingRow>
				</Card>
			</Section>

			<Section label={t('members_signin_title')}>
				<Card rows>
					<Row title={t('profile_signs_in_with')} meta={signsInWith}>
						{#snippet lead()}{@render icon(KeyRound)}{/snippet}
						{#snippet trail()}
							{#if mayManage}
								<Button variant="outline" size="sm" href="/settings/members"
									>{t('profile_signin_manage')}</Button
								>
							{/if}
						{/snippet}
					</Row>
					<Row title={t('sign_out')} meta={t('sign_out_hint')}>
						{#snippet lead()}{@render icon(LogOut)}{/snippet}
						{#snippet trail()}
							<Button variant="outline" size="sm" onclick={logout}>{t('sign_out_short')}</Button>
						{/snippet}
					</Row>
					<Row wrap whole title={t('sign_out_everywhere')} meta={t('sign_out_everywhere_hint')}>
						{#snippet lead()}{@render icon(ShieldOff)}{/snippet}
						{#snippet trail()}
							<Button
								variant="ghost"
								size="sm"
								class="text-destructive"
								onclick={() => (confirmingEverywhere = true)}
								>{t('sign_out_everywhere_short')}</Button
							>
						{/snippet}
					</Row>
				</Card>
				{#if !mayManage}
					<Notice tone="info">{t('profile_change_signin')}</Notice>
				{/if}
			</Section>

			<Section label={t('about_title')}>
				<Card rows>
					<Row
						title={[t('about_version'), session.appVersion].filter(Boolean).join(' ')}
						meta={t('about_license_value')}
						href={`${REPO}/releases`}
						{...external}
					>
						{#snippet lead()}{@render icon(Info)}{/snippet}
						{#snippet trail()}{@render out()}{/snippet}
					</Row>
					<Row
						title={t('about_docs')}
						href={`${REPO}/blob/main/docs/guide/README.md`}
						{...external}
					>
						{#snippet lead()}{@render icon(BookOpen)}{/snippet}
						{#snippet trail()}{@render out()}{/snippet}
					</Row>
					<Row title={t('about_security')} href={`${REPO}/blob/main/SECURITY.md`} {...external}>
						{#snippet lead()}{@render icon(Shield)}{/snippet}
						{#snippet trail()}{@render out()}{/snippet}
					</Row>
					<Row title={t('about_disclaimer')} href={`${REPO}/blob/main/DISCLAIMER.md`} {...external}>
						{#snippet lead()}{@render icon(FileText)}{/snippet}
						{#snippet trail()}{@render out()}{/snippet}
					</Row>
				</Card>
				<p class="text-ink-soft px-1 text-[0.8125rem]">{t('about_beta')}</p>
			</Section>
		</div>
	{/if}

	<Dialog
		open={confirmingEverywhere}
		title={t('sign_out_everywhere_confirm_title')}
		description={t('sign_out_everywhere_hint')}
		onclose={() => (confirmingEverywhere = false)}
	>
		{#snippet actions()}
			<Button variant="ghost" data-autofocus onclick={() => (confirmingEverywhere = false)}
				>{t('cancel')}</Button
			>
			<Button variant="primary" onclick={logoutEverywhere}>{t('sign_out_everywhere')}</Button>
		{/snippet}
	</Dialog>
</Page>
