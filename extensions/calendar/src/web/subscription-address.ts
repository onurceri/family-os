/**
 * Why a typed calendar address would be refused, as a catalog key; the server decides the same
 * (`https:` or `webcal:`, `http:` with the home network option, no user or password in it).
 */
export function addressError(raw: string, allowLocal: boolean): string | undefined {
	const typed = raw.trim();
	if (!/^(https?|webcals?):\/\/[^\s/]+/i.test(typed)) return 'calendar:error_sub_url';
	try {
		const url = new URL(typed.replace(/^webcals?:/i, 'https:'));
		if (url.username || url.password || !url.hostname) return 'calendar:error_sub_url';
		if (url.protocol === 'http:' && !allowLocal) return 'calendar:error_sub_url_local';
	} catch {
		return 'calendar:error_sub_url';
	}
	return undefined;
}
