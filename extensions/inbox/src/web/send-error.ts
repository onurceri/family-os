import { isApiError } from '@famos/api-client';

/** The line to show when what was shared was not taken. */
export function sendErrorKey(error: unknown): 'quota' | 'unreadable_photo' | 'error' {
	if (!isApiError(error)) return 'error';
	if (error.code === 'limit_reached') return 'quota';
	const reason = (error.details as { reason?: unknown } | undefined)?.reason;
	return reason === 'unreadable_photo' ? 'unreadable_photo' : 'error';
}
