<script lang="ts">
	import { Button } from '@famos/ui/button';
	import { t } from '#lib/i18n.svelte.js';
	import { linkableAddress } from '#lib/wrong-address.js';

	/** What to tell someone whose sign-in was refused because FamilyOS was opened at another address. */
	let { address, primary = false }: { address: string | null; primary?: boolean } = $props();
	const href = $derived(linkableAddress(address));
</script>

<div class="grid gap-2 text-sm" role="alert">
	<p class="text-attention font-semibold">{t('sign_in_wrong_address')}</p>
	{#if href && primary}
		<Button {href}>{t('sign_in_open_address', { address })}</Button>
	{:else if href}
		<a {href} class="text-ink font-semibold underline">{address}</a>
	{:else if address}
		<p class="font-semibold">{address}</p>
	{/if}
	<p class="text-ink-soft">{t('sign_in_wrong_address_hint')}</p>
</div>
