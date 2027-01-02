/**
 * A time field that is saved as soon as it changes, and may be emptied in the browser. An empty
 * time is never sent: the field says a time is needed, and other saves carry the saved one.
 */
export const timeError = (value: string): string | undefined =>
	value ? undefined : 'app:field_time_required';

/** What to send for the field: what it holds, or the saved time while it is empty. */
export const timeOr = (value: string, saved: string): string => value || saved;
