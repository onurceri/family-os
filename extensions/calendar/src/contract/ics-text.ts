/**
 * iCalendar text helpers (RFC 5545) shared by the server's feeds and the browser's one-event
 * share, so both write the same escaping and line folding.
 */

const encoder = new TextEncoder();

/** TEXT values: backslash, semicolon, comma and line breaks are escaped (RFC 5545 §3.3.11). */
export function escapeText(value: string): string {
	return value
		.replace(/\r\n|\r|\n/g, '\n')
		.replace(/[\\;,]/g, (c) => `\\${c}`)
		.replace(/\n/g, '\\n');
}

/** Folds a content line at 75 octets, never inside a UTF-8 character (RFC 5545 §3.1). */
export function foldLine(line: string): string {
	if (encoder.encode(line).length <= 75) return line;
	const parts: string[] = [];
	let current = '';
	let size = 0;
	for (const char of line) {
		const bytes = encoder.encode(char).length;
		if (size + bytes > 75) {
			parts.push(current);
			// Continuation lines start with a space, which counts toward their 75 octets.
			current = ' ';
			size = 1;
		}
		current += char;
		size += bytes;
	}
	parts.push(current);
	return parts.join('\r\n');
}
