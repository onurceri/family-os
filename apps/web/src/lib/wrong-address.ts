/** The address as a link target, only when it is a plain web address (never script or another scheme). */
export function linkableAddress(address: string | null): string | null {
	if (!address) return null;
	try {
		const url = new URL(address);
		return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
	} catch {
		return null;
	}
}
