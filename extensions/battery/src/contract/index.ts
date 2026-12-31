import { wholeRecord } from '@famos/sdk';
import { z } from 'zod';

/**
 * Where the family's screens show their battery level, besides Today (which always does). Which
 * screens show it at all is each screen's own permission.
 */
export const BatterySettingsSchema = z.object({
	/** On the pages a screen turns through between Today's turns. */
	pages: z.boolean().default(true),
	/** Over the photo slideshow. */
	slideshow: z.boolean().default(true),
	/** While the screen is dark at night: off, as it puts a little light in a dark room. */
	asleep: z.boolean().default(false),
});
export type BatterySettings = z.infer<typeof BatterySettingsSchema>;

export const DEFAULT_SETTINGS: BatterySettings = BatterySettingsSchema.parse({});

/** All three, as the settings page saves them: one left out is refused, never reset. */
export const UpdateSettingsInputSchema = wholeRecord(BatterySettingsSchema);
