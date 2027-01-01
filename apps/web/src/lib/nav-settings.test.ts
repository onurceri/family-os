import { describe, expect, it } from 'vitest';
import { orderedBy, settingsBySection } from './nav-order.js';

const names: Record<string, string> = {
	nav_profile: 'Profile & sign-in',
	nav_appearance: 'Appearance',
	nav_notifications: 'Notifications',
	nav_memory: 'Assistant memory',
	nav_connected_apps: 'Connected apps',
	nav_members: 'Members',
	nav_roles: 'Roles',
	nav_devices_displays: 'Devices',
	nav_extensions: 'Extensions',
	nav_language_region: 'Language & region',
	'ha:nav': 'Home Assistant',
};
const name = (key: string) => names[key] ?? key;

const SECTIONS = ['you', 'family'] as const;
type Part = (typeof SECTIONS)[number];
const page = (id: string, labelKey: string, section: Part, order: number) => ({
	id,
	labelKey,
	section,
	order,
});
const items = [
	page('core.members', 'nav_members', 'family', 10),
	page('core.roles', 'nav_roles', 'family', 20),
	page('ha', 'ha:nav', 'family', 52),
	page('core.extensions', 'nav_extensions', 'family', 40),
	page('core.language', 'nav_language_region', 'family', 44),
	page('core.devices', 'nav_devices_displays', 'family', 30),
	page('core.appearance', 'nav_appearance', 'you', 20),
	page('core.notifications', 'nav_notifications', 'you', 30),
	page('core.account', 'nav_profile', 'you', 10),
	page('core.memory', 'nav_memory', 'you', 40),
	page('core.apps', 'nav_connected_apps', 'you', 55),
];

function section(label: (key: string) => string, locale: string, id: Part): string[] {
	const parts = settingsBySection(items, SECTIONS, 'family', orderedBy(label, locale));
	return parts.find((s) => s.section === id)?.items.map((i) => label(i.labelKey)) ?? [];
}

describe('settings list', () => {
	it('keeps each part in the places its pages ask for, Profile first in You', () => {
		expect(section(name, 'en', 'you')).toEqual([
			'Profile & sign-in',
			'Appearance',
			'Notifications',
			'Assistant memory',
			'Connected apps',
		]);
		expect(section(name, 'en', 'family')).toEqual([
			'Members',
			'Roles',
			'Devices',
			'Extensions',
			'Language & region',
			'Home Assistant',
		]);
	});

	it("reads the same in the reader's language", () => {
		const turkish: Record<string, string> = { nav_members: 'Üyeler', nav_roles: 'Roller' };
		const family = section((key) => turkish[key] ?? name(key), 'tr', 'family');
		expect(family.slice(0, 2)).toEqual(['Üyeler', 'Roller']);
	});
});
