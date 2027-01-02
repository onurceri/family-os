/**
 * Why a theme or language pack was refused, as one of a few kinds a reader's language can say.
 * The server words the refusal in English (it names tokens and files); a page says the kind in
 * the reader's words and keeps that text as the detail.
 */
export type PackReason =
	| 'manifest'
	| 'version'
	| 'contrast'
	| 'tokens'
	| 'fonts'
	| 'too_large'
	| 'no_strings'
	| 'other';

const KINDS: readonly [PackReason, RegExp][] = [
	['manifest', /^Invalid manifest/],
	['version', /^The pack is made for FamilyOS/],
	['contrast', /^Contrast:/],
	['too_large', /^The pack is larger than/],
	['fonts', /^(Font|The fonts|The font name|At most \d+ font)/],
	['tokens', /^(Token|Missing token|tokens\b)/],
	['no_strings', /^The pack has no (catalogs|usable strings)/],
];

export const packReason = (detail: string): PackReason =>
	KINDS.find(([, pattern]) => pattern.test(detail))?.[0] ?? 'other';

/** An address a pack can be fetched from: https only. An empty one is the required field's. */
export const isHttpsAddress = (url: string): boolean => /^https:\/\//i.test(url.trim());
