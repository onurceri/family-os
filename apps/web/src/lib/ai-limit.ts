/** The largest budget (USD) and number of calls the server takes per month. */
export const MAX_COST = 10_000;
export const MAX_CALLS = 1_000_000;

/**
 * A limit as typed: a number, null when left empty (no limit), or `invalid` for anything else, so
 * that a typo is never saved as "no limit". Calls are whole; a budget takes a comma or a point.
 */
export function parseLimit(text: string, kind: 'cost' | 'calls'): number | null | 'invalid' {
	const typed = text.trim();
	if (!typed) return null;
	const shape = kind === 'calls' ? /^\d+$/ : /^(\d+([.,]\d*)?|[.,]\d+)$/;
	if (!shape.test(typed)) return 'invalid';
	const value = Number(typed.replace(',', '.'));
	return value > 0 && value <= (kind === 'calls' ? MAX_CALLS : MAX_COST) ? value : 'invalid';
}
