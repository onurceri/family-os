/** The limits the server takes for ambient mode's two timings. */
export const TIMING_RANGE = {
	idleMinutes: { min: 1, max: 240 },
	slideSeconds: { min: 5, max: 600 },
} as const;

/** Whether a typed value may be saved; an emptied number field gives null. */
export function timingFits(field: keyof typeof TIMING_RANGE, value: number | null): boolean {
	const { min, max } = TIMING_RANGE[field];
	return value !== null && Number.isInteger(value) && value >= min && value <= max;
}
