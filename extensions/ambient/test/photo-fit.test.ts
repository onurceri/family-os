import { describe, expect, it } from 'vitest';
import { photoFit } from '../src/web/photo-fit.js';

const wide = { width: 1280, height: 800 };
const upright = { width: 800, height: 1280 };

describe('how a photo is laid in its box', () => {
	it('fills the box when only a narrow edge is trimmed', () => {
		expect(photoFit({ width: 1920, height: 1280 }, wide)).toBe('cover');
		expect(photoFit({ width: 1920, height: 1080 }, wide)).toBe('cover');
		expect(photoFit({ width: 1600, height: 1200 }, wide)).toBe('cover');
		expect(photoFit({ width: 1200, height: 1600 }, upright)).toBe('cover');
	});

	it('shows the whole photo when filling would cut much of it away', () => {
		expect(photoFit({ width: 1200, height: 1600 }, wide)).toBe('contain');
		expect(photoFit({ width: 1080, height: 1920 }, wide)).toBe('contain');
		expect(photoFit({ width: 1200, height: 1200 }, wide)).toBe('contain');
		expect(photoFit({ width: 1600, height: 1200 }, upright)).toBe('contain');
		expect(photoFit({ width: 4000, height: 1000 }, wide)).toBe('contain');
	});

	it('cuts nothing while a size is not known', () => {
		expect(photoFit({ width: 0, height: 0 }, wide)).toBe('contain');
		expect(photoFit({ width: 1600, height: 1200 }, { width: 0, height: 0 })).toBe('contain');
	});
});
