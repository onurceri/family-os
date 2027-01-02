/**
 * Which reads have failed and not succeeded since, so a page never shows "nothing here" for what
 * it could not read. A server error or no answer at all is a failure; a refusal or "not found" is
 * an answer, and a read given up by the page itself says nothing.
 */
export function noteRead(failed: Set<string>, url: string, outcome: number | unknown): void {
	if (typeof outcome === 'number') {
		if (outcome >= 500) failed.add(url);
		else failed.delete(url);
	} else if ((outcome as { name?: unknown } | null)?.name !== 'AbortError') failed.add(url);
}
