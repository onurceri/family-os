export interface Size {
	width: number;
	height: number;
}

/** The least of a photo that must stay in view for it to fill its box. */
const ENOUGH = 0.8;

/**
 * How a photo is laid in its box: filling it (`cover`) when that trims only a narrow edge, else
 * whole (`contain`) with the box showing beside it, as when an upright photo is on a wide screen.
 */
export function photoFit(photo: Size, box: Size): 'cover' | 'contain' {
	if (!(photo.width > 0 && photo.height > 0 && box.width > 0 && box.height > 0)) return 'contain';
	const photoShape = photo.width / photo.height;
	const boxShape = box.width / box.height;
	const inView = Math.min(photoShape, boxShape) / Math.max(photoShape, boxShape);
	return inView >= ENOUGH ? 'cover' : 'contain';
}
