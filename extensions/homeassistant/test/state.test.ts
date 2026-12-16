import { describe, expect, it } from 'vitest';
import { parseState, toValue } from '../src/server/state.ts';

const body = (extra: Record<string, unknown>) =>
	JSON.stringify({
		last_reported: '2026-10-17T09:00:00+00:00',
		last_updated: '2026-10-17T09:00:00+00:00',
		context: { id: '01J', parent_id: null, user_id: null },
		...extra,
	});

const SENSOR = body({
	entity_id: 'sensor.outside_temperature',
	state: '15.6',
	attributes: {
		state_class: 'measurement',
		unit_of_measurement: '°C',
		device_class: 'temperature',
		friendly_name: 'Outside Temperature',
	},
	last_changed: '2026-10-17T08:30:00+00:00',
});

describe('parseState', () => {
	it('keeps the entity, the state, the unit, the class, the name, the temperature and when it changed', () => {
		expect(parseState(SENSOR)).toEqual({
			entityId: 'sensor.outside_temperature',
			state: '15.6',
			unit: '°C',
			deviceClass: 'temperature',
			name: 'Outside Temperature',
			temperature: null,
			percentage: null,
			percentageStep: null,
			levels: null,
			climate: null,
			alarm: null,
			changedAt: Date.parse('2026-10-17T08:30:00+00:00'),
		});
	});

	it('cuts long texts', () => {
		const long = 'x'.repeat(300);
		const picked = parseState(
			body({
				entity_id: 'sensor.long',
				state: long,
				attributes: { friendly_name: long },
				last_changed: '2026-10-17T08:30:00+00:00',
			}),
		);
		expect(picked?.state).toHaveLength(100);
		expect(picked?.name).toHaveLength(100);
	});

	it('refuses a person, a tracker and a zone', () => {
		const person = body({
			entity_id: 'person.alex',
			state: 'not_home',
			attributes: { latitude: 52.3601, longitude: 4.8866, gps_accuracy: 12, friendly_name: 'Alex' },
			last_changed: '2026-10-17T08:30:00+00:00',
		});
		expect(parseState(person)).toBeNull();
		for (const id of ['device_tracker.alex_phone', 'zone.home', 'person.sam'])
			expect(parseState(body({ entity_id: id, state: 'on', attributes: {} }))).toBeNull();
	});

	it('never lets coordinates through, even from a sensor that carries them', () => {
		const picked = parseState(
			body({
				entity_id: 'sensor.phone_location',
				state: 'School',
				attributes: {
					latitude: 52.3601,
					longitude: 4.8866,
					gps_accuracy: 5,
					friendly_name: 'Phone',
				},
				last_changed: '2026-10-17T08:30:00+00:00',
			}),
		);
		expect(picked).not.toBeNull();
		const shown = JSON.stringify([picked, toValue(picked as NonNullable<typeof picked>)]);
		expect(shown).not.toContain('52.36');
		expect(shown).not.toContain('4.88');
		expect(shown).not.toContain('latitude');
	});

	it.each([
		'',
		'not json',
		'[]',
		'null',
		'{"entity_id":"sensor.a"}',
		'{"entity_id":"sensor.a","state":5}',
		'{"entity_id":"sensor.A","state":"1"}',
	])('is null on %j', (text) => {
		expect(parseState(text)).toBeNull();
	});
});

const value = (entityId: string, state: string, attributes: Record<string, unknown> = {}) => {
	const picked = parseState(body({ entity_id: entityId, state, attributes }));
	if (!picked) throw new Error('refused');
	return toValue(picked);
};

describe('toValue', () => {
	it('reads a number with the unit as Home Assistant gives it', () => {
		const picked = parseState(SENSOR);
		expect(picked && toValue(picked)).toEqual({ kind: 'number', value: 15.6, unit: '°C' });
		expect(value('sensor.n', '-3')).toEqual({ kind: 'number', value: -3, unit: null });
		expect(value('sensor.n', '1e3', { unit_of_measurement: 'W' })).toEqual({
			kind: 'number',
			value: 1000,
			unit: 'W',
		});
	});

	it('reads an unknown or unavailable state as not available', () => {
		expect(value('sensor.a', 'unknown')).toEqual({ kind: 'unavailable' });
		expect(value('sensor.a', 'unavailable')).toEqual({ kind: 'unavailable' });
	});

	it('reads a timestamp sensor as a time', () => {
		expect(
			value('sensor.done', '2026-10-17T10:15:00+00:00', { device_class: 'timestamp' }),
		).toEqual({ kind: 'time', at: Date.parse('2026-10-17T10:15:00+00:00') });
	});

	it('reads a scene or a button as when it last ran', () => {
		// What the lab Home Assistant answered for a scene that had just run.
		expect(value('scene.evening', '2026-10-17T19:13:34.384776+00:00')).toEqual({
			kind: 'lastRun',
			at: Date.parse('2026-10-17T19:13:34.384776+00:00'),
		});
		expect(value('input_button.bell', '2026-10-17T10:15:00+00:00')).toMatchObject({
			kind: 'lastRun',
		});
		expect(value('button.doorbell', '2026-10-17T10:15:00+00:00')).toMatchObject({
			kind: 'lastRun',
		});
	});

	it('reads a scene that never ran as never run, and an unreachable one as not available', () => {
		expect(value('scene.evening', 'unknown')).toEqual({ kind: 'lastRun', at: null });
		expect(value('button.doorbell', 'unknown')).toEqual({ kind: 'lastRun', at: null });
		expect(value('scene.evening', 'unavailable')).toEqual({ kind: 'unavailable' });
		expect(value('scene.evening', 'not a time')).toEqual({ kind: 'unavailable' });
	});

	it('reads an enum sensor as Home Assistant’s own word', () => {
		expect(value('sensor.mode', 'eco', { device_class: 'enum', options: ['eco'] })).toEqual({
			kind: 'text',
			text: 'eco',
		});
	});

	it('reads a binary sensor as on or off with its class', () => {
		expect(value('binary_sensor.door', 'on', { device_class: 'door' })).toEqual({
			kind: 'binary',
			on: true,
			deviceClass: 'door',
		});
		expect(value('binary_sensor.door', 'off')).toEqual({
			kind: 'binary',
			on: false,
			deviceClass: null,
		});
	});

	it('reads a light, a switch and a fan as on or off', () => {
		expect(value('light.kitchen', 'on')).toEqual({ kind: 'binary', on: true, deviceClass: null });
		expect(value('switch.heater', 'off')).toEqual({ kind: 'binary', on: false, deviceClass: null });
	});

	it('reads a fan with its speed, and only a fan', () => {
		expect(value('fan.winix_play_room', 'on', { percentage: 25, percentage_step: 25 })).toEqual({
			kind: 'binary',
			on: true,
			deviceClass: null,
			speed: { percentage: 25, step: 25 },
		});
		expect(value('fan.old', 'off')).toEqual({
			kind: 'binary',
			on: false,
			deviceClass: null,
			speed: { percentage: null, step: null },
		});
		// Only numbers count.
		expect(value('fan.odd', 'on', { percentage: '50', percentage_step: null })).toMatchObject({
			speed: { percentage: null, step: null },
		});
		expect(value('light.kitchen', 'on', { percentage: 25, percentage_step: 25 })).toEqual({
			kind: 'binary',
			on: true,
			deviceClass: null,
		});
	});

	it('reads a lock and a cover by their state words', () => {
		expect(value('lock.front_door', 'jammed')).toEqual({
			kind: 'state',
			domain: 'lock',
			state: 'jammed',
			temperature: null,
		});
		expect(value('cover.garage', 'opening')).toMatchObject({ kind: 'state', domain: 'cover' });
	});

	it('reads a valve, a vacuum and a media player by their state words', () => {
		expect(value('valve.garden', 'open')).toEqual({
			kind: 'state',
			domain: 'valve',
			state: 'open',
			temperature: null,
		});
		expect(value('vacuum.robot', 'docked')).toEqual({
			kind: 'state',
			domain: 'vacuum',
			state: 'docked',
			temperature: null,
		});
		expect(value('media_player.tv', 'playing')).toEqual({
			kind: 'state',
			domain: 'media_player',
			state: 'playing',
			temperature: null,
		});
		expect(value('media_player.tv', 'off')).toMatchObject({ kind: 'state', state: 'off' });
		expect(value('media_player.tv', 'unavailable')).toEqual({ kind: 'unavailable' });
	});

	it('reads a thermostat: its mode, the room, its target, what it does, its preset and unit', () => {
		const read = value('climate.hall', 'heat', {
			current_temperature: 21.5,
			temperature: 23,
			hvac_modes: ['heat', 'off'],
			hvac_action: 'heating',
			preset_mode: 'eco',
			temperature_unit: '°C',
			friendly_name: 'Hall',
		});
		expect(read).toEqual({
			kind: 'state',
			domain: 'climate',
			state: 'heat',
			temperature: 21.5,
			climate: {
				target: 23,
				low: null,
				high: null,
				action: 'heating',
				preset: 'eco',
				unit: '°C',
				min: null,
				max: null,
				step: null,
				modes: ['heat', 'off'],
				presets: [],
			},
		});
	});

	it('reads the range of a thermostat that heats and cools, and nothing it does not say', () => {
		const read = value('climate.hall', 'heat_cool', {
			current_temperature: 21,
			target_temp_low: 20,
			target_temp_high: 24,
		});
		expect(read).toMatchObject({
			climate: { target: null, low: 20, high: 24, action: null, preset: null, unit: null },
		});
	});

	it('reads an alarm panel by its state and what it asks for, and nothing else of it', () => {
		const read = value('alarm_control_panel.home', 'armed_away', {
			code_format: 'number',
			changed_by: 'Keypad 1',
			code_arm_required: true,
			friendly_name: 'Home alarm',
			// Home, away, night and triggering (8, never offered).
			supported_features: 15,
		});
		expect(read).toEqual({
			kind: 'state',
			domain: 'alarm_control_panel',
			state: 'armed_away',
			temperature: null,
			alarm: { codeFormat: 'number', codeToArm: true, modes: ['home', 'away', 'night'] },
		});
	});

	it('reads what an alarm asks for as Home Assistant defaults it', () => {
		const plain = value('alarm_control_panel.home', 'disarmed', {});
		expect(plain).toMatchObject({ alarm: { codeFormat: null, codeToArm: true, modes: [] } });
		const text = value('alarm_control_panel.home', 'disarmed', {
			code_format: 'text',
			code_arm_required: false,
			supported_features: 48,
		});
		expect(text).toMatchObject({
			alarm: { codeFormat: 'text', codeToArm: false, modes: ['vacation', 'custom_bypass'] },
		});
		const odd = value('alarm_control_panel.home', 'disarmed', {
			code_format: 'emoji',
			supported_features: '2',
		});
		expect(odd).toMatchObject({ alarm: { codeFormat: null, modes: [] } });
	});

	it('says any other state as Home Assistant says it', () => {
		expect(value('weather.home', 'sunny')).toEqual({ kind: 'text', text: 'sunny' });
		expect(value('select.mode', 'eco')).toEqual({ kind: 'text', text: 'eco' });
	});

	it('does not make a number of an odd text', () => {
		expect(value('sensor.x', '12abc')).toEqual({ kind: 'text', text: '12abc' });
		expect(value('sensor.x', 'Infinity')).toEqual({ kind: 'text', text: 'Infinity' });
	});
});

describe('what a thing can be set to', () => {
	it('reads a light that dims, as a brightness in percent', () => {
		const dim = (attributes: Record<string, unknown>, state = 'on') =>
			value('light.kitchen', state, attributes);
		expect(dim({ brightness: 153, supported_color_modes: ['brightness'] })).toEqual({
			kind: 'binary',
			on: true,
			deviceClass: null,
			levels: { brightness: { percent: 60 } },
		});
		expect(dim({ brightness: 255 })).toMatchObject({ levels: { brightness: { percent: 100 } } });
		// The dimmest a light can be and still be on is 1 percent, never 0.
		expect(dim({ brightness: 1 })).toMatchObject({ levels: { brightness: { percent: 1 } } });
		// Off, the brightness is not reported, and the light still dims.
		expect(dim({ brightness: null, supported_color_modes: ['hs', 'color_temp'] }, 'off')).toEqual({
			kind: 'binary',
			on: false,
			deviceClass: null,
			levels: { brightness: { percent: null } },
		});
	});

	it('does not offer a brightness to a light that is only on or off', () => {
		for (const attributes of [
			{ supported_color_modes: ['onoff'] },
			{ supported_color_modes: ['onoff'], brightness: null },
			{},
			{ supported_color_modes: 'brightness' },
		])
			expect(value('light.kitchen', 'on', attributes)).toEqual({
				kind: 'binary',
				on: true,
				deviceClass: null,
			});
		// Only a light has a brightness.
		expect(value('switch.heater', 'on', { brightness: 100 })).toEqual({
			kind: 'binary',
			on: true,
			deviceClass: null,
		});
	});

	it('reads a position for a cover and for a valve, and none when it is not reported', () => {
		expect(value('cover.window', 'open', { current_position: 40 })).toEqual({
			kind: 'state',
			domain: 'cover',
			state: 'open',
			temperature: null,
			levels: { position: { percent: 40 } },
		});
		expect(value('valve.garden', 'closed', { current_position: 0 })).toMatchObject({
			domain: 'valve',
			levels: { position: { percent: 0 } },
		});
		expect(value('cover.window', 'open', { current_position: 140 })).toMatchObject({
			levels: { position: { percent: 100 } },
		});
		for (const attributes of [{}, { current_position: null }, { current_position: '40' }])
			expect(value('cover.window', 'open', attributes)).toEqual({
				kind: 'state',
				domain: 'cover',
				state: 'open',
				temperature: null,
			});
	});

	it('reads a humidifier’s target, limits and modes', () => {
		expect(
			value('humidifier.bedroom', 'on', {
				humidity: 45,
				min_humidity: 30,
				max_humidity: 80,
				available_modes: ['normal', 'sleep', 'auto'],
				mode: 'normal',
			}),
		).toEqual({
			kind: 'binary',
			on: true,
			deviceClass: null,
			levels: {
				humidity: { target: 45, min: 30, max: 80 },
				mode: { options: ['normal', 'sleep', 'auto'], current: 'normal' },
			},
		});
		// No limits, no target: no slider. No modes: no mode.
		expect(value('humidifier.bedroom', 'on', { humidity: 45 })).toEqual({
			kind: 'binary',
			on: true,
			deviceClass: null,
		});
		expect(
			value('humidifier.bedroom', 'off', { humidity: 45, min_humidity: 80, max_humidity: 30 }),
		).toEqual({ kind: 'binary', on: false, deviceClass: null });
		expect(value('humidifier.bedroom', 'on', { available_modes: ['eco'] })).toMatchObject({
			levels: { mode: { options: ['eco'], current: null } },
		});
	});

	it('reads a media player’s volume as a percentage', () => {
		expect(value('media_player.tv', 'playing', { volume_level: 0.3 })).toEqual({
			kind: 'state',
			domain: 'media_player',
			state: 'playing',
			temperature: null,
			levels: { volume: { percent: 30 } },
		});
		expect(value('media_player.tv', 'off', { volume_level: 1.5 })).toMatchObject({
			levels: { volume: { percent: 100 } },
		});
		expect(value('media_player.tv', 'playing', {})).not.toHaveProperty('levels');
	});

	it('reads the presets of a fan, keeping only words', () => {
		expect(
			value('fan.winix_play_room', 'on', {
				percentage: 25,
				percentage_step: 25,
				preset_modes: ['auto', 'sleep'],
				preset_mode: null,
			}),
		).toEqual({
			kind: 'binary',
			on: true,
			deviceClass: null,
			speed: { percentage: 25, step: 25 },
			levels: { preset: { options: ['auto', 'sleep'], current: null } },
		});
		expect(
			value('fan.winix_play_room', 'on', {
				preset_modes: ['auto', 5, '', '  ', 'x'.repeat(100), 'sleep'],
				preset_mode: 'sleep',
			}),
		).toMatchObject({ levels: { preset: { options: ['auto', 'sleep'], current: 'sleep' } } });
		expect(value('fan.winix_play_room', 'on', { preset_modes: [] })).not.toHaveProperty('levels');
		expect(value('fan.winix_play_room', 'on', { preset_modes: 'auto' })).not.toHaveProperty(
			'levels',
		);
	});

	it('keeps no more than a few dozen options', () => {
		const many = Array.from({ length: 50 }, (_, i) => `mode_${i}`);
		const read = value('fan.x', 'on', { preset_modes: many });
		expect(read.kind === 'binary' && read.levels?.preset?.options).toHaveLength(20);
	});

	it('says nothing of a thing that is not available', () => {
		expect(value('cover.window', 'unavailable', { current_position: 40 })).toEqual({
			kind: 'unavailable',
		});
	});
});
