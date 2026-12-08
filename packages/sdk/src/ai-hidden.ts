import { z } from 'zod';

const hidden = z.registry<{ hidden: true }>();

/**
 * Leaves a field of an action's input out of the schema the model is shown (the action still
 * accepts it from a person or a program). For a field only a person sets.
 */
export function hideFromAi<T extends z.ZodType>(field: T): T {
	hidden.add(field, { hidden: true });
	return field;
}

/** Whether {@link hideFromAi} was applied to this field. */
export const isHiddenFromAi = (field: z.ZodType): boolean => hidden.has(field);
