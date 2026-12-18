import { defineAction, defineRoute, FamosError, storedAsWhole, type UnitOfWork } from '@famos/sdk';
import {
	type AmbientSettings,
	AmbientSettingsSchema,
	roundCoordinate,
	type StoredSettings,
	TimingSchema,
	UpdateTimingInputSchema,
	UpdateWeatherInputSchema,
} from '../contract/index.ts';
import { ambientManage, settingsChanged } from './capabilities.ts';
import { loadSettings, saveSettings } from './store.ts';

/** Settings as the API shows them. */
export function toView(settings: StoredSettings): AmbientSettings {
	return {
		weather: settings.weather,
		timing: settings.timing,
	};
}

async function update(
	uow: UnitOfWork,
	change: (current: StoredSettings) => StoredSettings,
): Promise<AmbientSettings & { before: AmbientSettings }> {
	const { settings, version } = await loadSettings(uow.db);
	const next = change(settings);
	await saveSettings(uow.db, next, version, uow.clock.now());
	uow.emit(settingsChanged, {});
	return { ...toView(next), before: toView(settings) };
}

const SettingsChangeSchema = AmbientSettingsSchema.extend({
	before: AmbientSettingsSchema.optional(),
});

export const updateWeather = defineAction({
	id: 'ambient.updateWeather',
	title: 'Turn the weather on displays on or off, and choose the place',
	draftTitle: 'ambient:draft_title_update_weather',
	input: UpdateWeatherInputSchema,
	output: SettingsChangeSchema,
	requires: ambientManage.id,
	approval: 'ai',
	undo: ({ before }) =>
		before ? { actionId: 'ambient.updateWeather', input: before.weather } : null,
	ai: {
		thing: 'ambient.display',
		direct: true,
		agentsOnly: true,
		description:
			'Turn the weather on the family displays on or off, and choose its place (a name with its latitude and longitude).',
	},
	run: (uow, input) => {
		if (input.enabled && !input.place)
			throw new FamosError('bad_request', 'Choose a place for the weather');
		const place = input.place && {
			name: input.place.name,
			latitude: roundCoordinate(input.place.latitude),
			longitude: roundCoordinate(input.place.longitude),
		};
		return update(uow, (current) => ({ ...current, weather: { enabled: input.enabled, place } }));
	},
});

export const updateTiming = defineAction({
	id: 'ambient.updateTiming',
	title: 'Set when displays switch to ambient mode and how long each photo stays',
	draftTitle: 'ambient:draft_title_update_timing',
	input: UpdateTimingInputSchema,
	// Waiting from when a field left out meant empty (or its default): read that way.
	storedInput: storedAsWhole(TimingSchema),
	output: SettingsChangeSchema,
	requires: ambientManage.id,
	approval: 'ai',
	undo: ({ before }) =>
		before ? { actionId: 'ambient.updateTiming', input: before.timing } : null,
	ai: {
		thing: 'ambient.display',
		direct: true,
		agentsOnly: true,
		description:
			'Set after how many idle minutes the family displays show photos, and how many seconds each photo stays.',
	},
	run: (uow, input) => update(uow, (current) => ({ ...current, timing: input })),
});

export const getSettings = defineRoute({
	method: 'get',
	path: '/settings',
	operationId: 'ambient.getSettings',
	summary: 'Display content settings',
	requires: ambientManage.id,
	response: AmbientSettingsSchema,
	async handle(ctx) {
		return toView((await loadSettings(ctx.db)).settings);
	},
});
