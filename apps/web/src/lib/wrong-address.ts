import { t } from './i18n.svelte.js';

/** What to tell someone whose sign-in was refused because FamilyOS was opened at another address. */
export function wrongAddressText(address: string | null): string {
	const where = address
		? t('sign_in_wrong_address', { address })
		: t('sign_in_wrong_address_unknown');
	return `${where} ${t('sign_in_wrong_address_hint')}`;
}
