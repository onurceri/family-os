import { FIELD_REASON } from '@famos/ui/forms';

/** What is wrong with the day a treatment was given: none chosen, or a day that has not come. */
export function givenOnError(givenOn: string, today: string): string | undefined {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(givenOn)) return FIELD_REASON.date;
	return givenOn > today ? 'pets:treatment_future' : undefined;
}
