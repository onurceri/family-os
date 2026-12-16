import { describe, expect, it } from 'vitest';
import type { Climate, Value } from '../src/contract/index.ts';
import en from '../src/messages/en.json' with { type: 'json' };
import tr from '../src/messages/tr.json' with { type: 'json' };
import { describeValue, numberWords, timeWords, type WordDeps } from '../src/web/words.ts';

const deps = (catalog: Record<string, string> = en): WordDeps => ({
	t: (key, params) =>
		(catalog[key] as string).replace(/{{(\w+)}}/g, (_, name: string) => params?.[name] ?? ''),
	number: (n) => numberWords(n, 'en-US'),
	time: (at) => `time:${at}`,
});

const binary = (deviceClass: string | null, on: boolean) =>
	describeValue({ kind: 'binary', on, deviceClass }, deps());

describe('describeValue', () => {
	it('says a number with its unit, at most one decimal', () => {
		expect(describeValue({ kind: 'number', value: 21.5, unit: '°C' }, deps()).text).toBe('21.5 °C');
		expect(describeValue({ kind: 'number', value: 21, unit: '°C' }, deps()).text).toBe('21 °C');
		expect(describeValue({ kind: 'number', value: 21.46, unit: '%' }, deps()).text).toBe('21.5 %');
		expect(describeValue({ kind: 'number', value: 1234.5, unit: null }, deps()).text).toBe(
			'1,234.5',
		);
	});

	it('does not round a small reading away', () => {
		expect(describeValue({ kind: 'number', value: 0.00275, unit: 'MWh' }, deps()).text).toBe(
			'0.0028 MWh',
		);
		expect(describeValue({ kind: 'number', value: 0, unit: 'W' }, deps()).text).toBe('0 W');
	});

	it('follows the region’s number format', () => {
		const german: WordDeps = { ...deps(), number: (n) => numberWords(n, 'de-DE') };
		expect(describeValue({ kind: 'number', value: 21.5, unit: '°C' }, german).text).toBe('21,5 °C');
	});

	it('says unavailable softly', () => {
		expect(describeValue({ kind: 'unavailable' }, deps())).toEqual({
			text: 'Not available',
			tone: 'soft',
		});
	});

	it('says text as it is', () => {
		expect(describeValue({ kind: 'text', text: 'eco' }, deps())).toEqual({
			text: 'eco',
			tone: 'ink',
		});
	});

	it('says a time through the time formatter', () => {
		expect(describeValue({ kind: 'time', at: 5 }, deps()).text).toBe('time:5');
	});

	it('says when a scene or a button last ran, and that it never has', () => {
		expect(describeValue({ kind: 'lastRun', at: 5 }, deps())).toEqual({
			text: 'Last run time:5',
			tone: 'ink',
		});
		expect(describeValue({ kind: 'lastRun', at: null }, deps())).toEqual({
			text: 'Never run',
			tone: 'soft',
		});
		expect(describeValue({ kind: 'lastRun', at: 5 }, deps(tr)).text).toBe('Son çalıştırma: time:5');
		expect(describeValue({ kind: 'lastRun', at: null }, deps(tr)).text).toBe('Hiç çalıştırılmadı');
	});

	it('says a last run on another day with its date, through the same time words', () => {
		const now = Date.parse('2026-10-17T12:00:00Z');
		const words: WordDeps = {
			...deps(),
			time: (when) => timeWords(when, now, 'en-GB', 'h23', 'UTC'),
		};
		const yesterday = Date.parse('2026-10-16T22:10:00Z');
		const today = Date.parse('2026-10-17T09:30:00Z');
		expect(describeValue({ kind: 'lastRun', at: yesterday }, words).text).toBe(
			'Last run 16 Oct, 22:10',
		);
		expect(describeValue({ kind: 'lastRun', at: today }, words).text).toBe('Last run 09:30');
	});

	it.each([
		['door', 'Open', 'Closed'],
		['window', 'Open', 'Closed'],
		['garage_door', 'Open', 'Closed'],
		['opening', 'Open', 'Closed'],
		['motion', 'Detected', 'Clear'],
		['occupancy', 'Detected', 'Clear'],
		['presence', 'Detected', 'Clear'],
		['moisture', 'Wet', 'Dry'],
		['smoke', 'Alert', 'OK'],
		['gas', 'Alert', 'OK'],
		['carbon_monoxide', 'Alert', 'OK'],
		['safety', 'Alert', 'OK'],
		['problem', 'Alert', 'OK'],
		['battery', 'Low', 'Normal'],
		['lock', 'Unlocked', 'Locked'],
		['plug', 'On', 'Off'],
		['power', 'On', 'Off'],
		['running', 'On', 'Off'],
		[null, 'On', 'Off'],
		['something_new', 'On', 'Off'],
	])('says a %s binary sensor as %s and %s', (deviceClass, on, off) => {
		expect(binary(deviceClass, true).text).toBe(on);
		expect(binary(deviceClass, false).text).toBe(off);
	});

	it('says a lock, a cover and a thermostat', () => {
		const state = (
			domain:
				| 'lock'
				| 'cover'
				| 'climate'
				| 'valve'
				| 'vacuum'
				| 'media_player'
				| 'alarm_control_panel',
			word: string,
			temperature: number | null = null,
		) => describeValue({ kind: 'state', domain, state: word, temperature }, deps());
		expect(state('lock', 'locked').text).toBe('Locked');
		expect(state('lock', 'unlocking').text).toBe('Unlocking…');
		expect(state('lock', 'jammed').tone).toBe('attention');
		expect(state('cover', 'closed').text).toBe('Closed');
		expect(state('cover', 'opening').text).toBe('Opening…');
		expect(state('climate', 'heat', 21.5).text).toBe('Heating · 21.5°');
		expect(state('climate', 'off').text).toBe('Off');
		expect(state('climate', 'dry').text).toBe('Drying');
		expect(state('climate', 'eco_boost').text).toBe('eco_boost');
		expect(state('valve', 'closing').text).toBe('Closing…');
		expect(state('vacuum', 'cleaning').text).toBe('Cleaning');
		expect(state('vacuum', 'returning').text).toBe('Going home');
		expect(state('vacuum', 'docked').text).toBe('Docked');
		expect(state('vacuum', 'error').tone).toBe('attention');
		expect(state('vacuum', 'docked').tone).toBe('ink');
		expect(state('media_player', 'playing').text).toBe('Playing');
		expect(state('media_player', 'buffering').text).toBe('Loading');
		expect(state('media_player', 'standby').text).toBe('Standby');
		expect(state('media_player', 'something_new').text).toBe('something_new');
	});

	it('says an alarm, in the attention colour while it sounds or is about to', () => {
		const alarm = (word: string) =>
			describeValue(
				{ kind: 'state', domain: 'alarm_control_panel', state: word, temperature: null },
				deps(),
			);
		expect(alarm('disarmed')).toEqual({ text: 'Disarmed', tone: 'ink' });
		expect(alarm('armed_away')).toEqual({ text: 'Armed, away', tone: 'ink' });
		expect(alarm('armed_night').text).toBe('Armed, night');
		expect(alarm('arming').text).toBe('Arming');
		expect(alarm('pending')).toEqual({ text: 'About to sound', tone: 'attention' });
		expect(alarm('triggered')).toEqual({ text: 'Sounding', tone: 'attention' });
		expect(alarm('something_new')).toEqual({ text: 'something_new', tone: 'ink' });
	});

	it('says what a thermostat does, the room and its target, and a short preset', () => {
		const climate = (word: string, temperature: number | null, extra: Partial<Climate> = {}) =>
			describeValue(
				{
					kind: 'state',
					domain: 'climate',
					state: word,
					temperature,
					climate: {
						target: null,
						low: null,
						high: null,
						action: null,
						preset: null,
						unit: null,
						...extra,
					},
				},
				deps(),
			).text;
		expect(climate('heat', 21.5, { target: 22, action: 'heating' })).toBe('Heating · 21.5° → 22°');
		expect(climate('heat', 22, { target: 22, action: 'idle' })).toBe('Idle · 22°');
		expect(climate('cool', 26, { target: 24 })).toBe('Cooling · 26° → 24°');
		expect(climate('heat', null, { target: 22 })).toBe('Heating · 22°');
		expect(climate('heat_cool', 21, { low: 20, high: 24 })).toBe(
			'Heating and cooling · 21° · 20–24°',
		);
		expect(climate('heat', 19, { target: 19, action: 'heating', preset: 'eco' })).toBe(
			'Heating · 19° · Eco',
		);
		expect(climate('heat', 19, { target: 19, preset: 'none' })).toBe('Heating · 19°');
		expect(climate('off', 18.5, { target: 21, action: 'off' })).toBe('Off · 18.5°');
		expect(
			describeValue(
				{
					kind: 'state',
					domain: 'climate',
					state: 'heat',
					temperature: 21,
					climate: {
						target: 22,
						low: null,
						high: null,
						action: 'heating',
						preset: null,
						unit: null,
					},
				},
				deps(tr),
			).text,
		).toBe('Isıtıyor · 21° → 22°');
	});

	it('asks for a look at an alert, and at nothing else', () => {
		expect(binary('smoke', true).tone).toBe('attention');
		expect(binary('smoke', false).tone).toBe('ink');
		expect(binary('door', true).tone).toBe('ink');
	});

	it('has every word in Turkish too', () => {
		for (const key of Object.keys(en).filter((k) => k.startsWith('value_')))
			expect(tr).toHaveProperty(key);
	});
});

describe('timeWords', () => {
	const now = Date.parse('2026-10-17T12:00:00Z');
	it('says a time today as a clock time', () => {
		expect(timeWords(Date.parse('2026-10-17T09:30:00Z'), now, 'en-GB', 'h23', 'UTC')).toBe('09:30');
		expect(timeWords(Date.parse('2026-10-17T21:30:00Z'), now, 'en-US', 'h12', 'UTC')).toBe(
			'09:30 PM',
		);
	});

	it('adds the date for another day, in the family’s time zone', () => {
		expect(timeWords(Date.parse('2026-10-16T09:30:00Z'), now, 'en-GB', 'h23', 'UTC')).toBe(
			'16 Oct, 09:30',
		);
		// 23:30 UTC is already the 18th in Tokyo, and so is not "today" there.
		expect(
			timeWords(Date.parse('2026-10-17T23:30:00Z'), now, 'en-GB', 'h23', 'Asia/Tokyo'),
		).toContain('18');
	});
});

describe('a fan with speeds', () => {
	const fan = (on: boolean, percentage: number | null, step: number | null) =>
		describeValue({ kind: 'binary', on, deviceClass: null, speed: { percentage, step } }, deps())
			.text;

	it('says the speed it is on, and On or Off when it has none to say', () => {
		expect(fan(true, 25, 25)).toBe('Speed 1');
		expect(fan(true, 100, 25)).toBe('Speed 4');
		expect(fan(false, 0, 25)).toBe('Off');
		expect(fan(true, null, 25)).toBe('On');
		expect(fan(true, 50, null)).toBe('On');
		expect(fan(true, 100, 1)).toBe('On');
		expect(fan(true, 100, 100 / 7)).toBe('On');
	});
});

describe('the level on a row', () => {
	const say = (value: Value, catalog: Record<string, string> = en) =>
		describeValue(value, deps(catalog)).text;
	const light = (on: boolean, percent: number | null): Value => ({
		kind: 'binary',
		on,
		deviceClass: null,
		levels: { brightness: { percent } },
	});
	const humidifier = (on: boolean, mode: string | null): Value => ({
		kind: 'binary',
		on,
		deviceClass: null,
		levels: {
			humidity: { target: 45, min: 30, max: 80 },
			mode: { options: ['normal', 'sleep', 'comfortable_mode'], current: mode },
		},
	});
	const cover = (domain: 'cover' | 'valve', state: string, percent: number | null): Value => ({
		kind: 'state',
		domain,
		state,
		temperature: null,
		levels: { position: { percent } },
	});

	it('says how bright a light that is on is', () => {
		expect(say(light(true, 60))).toBe('On · 60 %');
		expect(say(light(false, null))).toBe('Off');
		expect(say(light(true, null))).toBe('On');
	});

	it('says how far a cover or a valve is open, and only while it is open', () => {
		expect(say(cover('cover', 'open', 40))).toBe('Open · 40 %');
		expect(say(cover('valve', 'open', 100))).toBe('Open · 100 %');
		expect(say(cover('cover', 'closed', 0))).toBe('Closed');
		expect(say(cover('cover', 'opening', 20))).toBe('Opening…');
		expect(say(cover('cover', 'open', null))).toBe('Open');
	});

	it('says a humidifier’s target, and its mode only when it is short', () => {
		expect(say(humidifier(true, null))).toBe('On · 45 %');
		expect(say(humidifier(true, 'sleep'))).toBe('On · 45 % · Sleep');
		expect(say(humidifier(true, 'comfortable_mode'))).toBe('On · 45 %');
		expect(say(humidifier(false, 'sleep'))).toBe('Off');
	});

	it('keeps a media player’s state, without the volume', () => {
		expect(
			say({
				kind: 'state',
				domain: 'media_player',
				state: 'playing',
				temperature: null,
				levels: { volume: { percent: 30 } },
			}),
		).toBe('Playing');
	});

	it('says a fan’s preset when one is active, else its speed', () => {
		const fan = (current: string | null): Value => ({
			kind: 'binary',
			on: true,
			deviceClass: null,
			speed: { percentage: 50, step: 25 },
			levels: { preset: { options: ['auto', 'quiet night'], current } },
		});
		expect(say(fan(null))).toBe('Speed 2');
		expect(say(fan('auto'))).toBe('Auto');
		// Not one of the common words: as Home Assistant gives it.
		expect(say(fan('quiet night'))).toBe('quiet night');
	});

	it('writes a percentage the way the language does', () => {
		expect(say(light(true, 60), tr)).toBe('Açık · %60');
	});
});
