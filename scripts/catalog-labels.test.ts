import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (path: string): Record<string, string> =>
	JSON.parse(readFileSync(`${root}${path}`, 'utf8'));

const languages = ['en', ...readdirSync(`${root}languages`).filter((name) => !name.includes('.'))];
const appCatalog = (code: string) =>
	read(code === 'en' ? 'apps/web/src/messages/en.json' : `languages/${code}/app.json`);

describe('settings search', () => {
	// "temperature" found nothing although Language & region sets it.
	it.each(languages)('finds Language & region by the temperature setting (%s)', (code) => {
		const app = appCatalog(code);
		expect(app.nav_language_region_words).toContain(
			app.region_temperature?.toLocaleLowerCase(code),
		);
	});
});

describe('the More page', () => {
	// Spanish had "Hogar" twice: the group of household pages and the Home page's own tile.
	it.each(languages)('names its household group unlike the Home page (%s)', (code) => {
		const home = read(`extensions/home/src/messages/${code}.json`);
		expect(appCatalog(code).more_group_household).not.toBe(home.nav);
	});
});
