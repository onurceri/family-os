/**
 * The picture in the weather window: a sky for the time of day, hills and a ground, and on top
 * what the weather does. Only theme tokens, drawn as plain SVG so old browsers show the same
 * thing. Kept pure: the weather code picks the kind, the clock and the sun's times the phase.
 */
import { type WeatherKind, weatherKind } from '@famos/time';

export type SkyPhase = 'dawn' | 'day' | 'dusk' | 'night';

const DAWN_BEFORE = 45;
const DAWN_AFTER = 90;
const DUSK_BEFORE = 75;
const DUSK_AFTER = 45;
const DEFAULT_SUNRISE = 7 * 60;
const DEFAULT_SUNSET = 19 * 60;

/** Minutes of the day on the clock of `timeZone`. */
export function minutesOfDay(at: number, timeZone: string): number {
	const parts = new Intl.DateTimeFormat('en', {
		timeZone,
		hour: '2-digit',
		minute: '2-digit',
		hourCycle: 'h23',
	}).formatToParts(at);
	const value = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
	return value('hour') * 60 + value('minute');
}

/** Dawn and dusk sit around sunrise and sunset; without those, 7:00 and 19:00. */
export function skyPhase(
	now: number,
	timeZone: string,
	sunrise?: number | null,
	sunset?: number | null,
): SkyPhase {
	const at = minutesOfDay(now, timeZone);
	const rise = sunrise ? minutesOfDay(sunrise, timeZone) : DEFAULT_SUNRISE;
	const set = sunset ? minutesOfDay(sunset, timeZone) : DEFAULT_SUNSET;
	if (at >= rise - DAWN_BEFORE && at < rise + DAWN_AFTER) return 'dawn';
	if (at >= set - DUSK_BEFORE && at < set + DUSK_AFTER) return 'dusk';
	return at >= rise + DAWN_AFTER && at < set - DUSK_BEFORE ? 'day' : 'night';
}

/** The ground under the text: by night and at dusk its own, by day for the rest. */
export const groundToken = (phase: SkyPhase) =>
	phase === 'night' ? 'ground-night' : phase === 'dusk' ? 'ground-dusk' : 'ground-day';

const token = (name: string) => `var(--${name})`;

/** A repeatable scatter: the same sky every time it is drawn. */
function scatter(seed: number) {
	let state = seed;
	return () => {
		state = (state * 16807) % 2147483647;
		return state / 2147483647;
	};
}

const CLOUD = 'M0 30a15 15 0 0 1 12-23 21 21 0 0 1 39-6 16 16 0 0 1 20 29z';
// The land goes on far past the view box on both sides, so that a window of any shape is filled
// without the middle of the picture being cut.
const FAR_HILL =
	'M-1200 180q150-40 300 0t300 0t300 0T0 186C44 148 84 150 122 176S206 166 256 140q150 60 300 40t300 0t300 0t300 0V296H-1200z';
const NEAR_HILL =
	'M-1200 214q150-30 300 0t300 0t300 0T0 214c52-30 96-22 138-4s78 6 118-16q150 40 300 20t300 0t300 0t300 0V296H-1200z';
const FRONT =
	'M-1200 234q150-20 300 0t300 0t300 0T0 234c60-22 120-14 256-20q150 30 300 20t300 0t300 0t300 0v130H-1200z';
const TREES =
	'M98 222l13-40 13 40zM118 224l10-31 10 31zM214 208l12-38 12 38zM-190 226l13-40 13 40zM-168 228l10-31 10 31zM-420 224l12-36 12 36zM352 228l13-40 13 40zM540 222l10-31 10 31zM560 224l13-40 13 40zM-660 228l13-40 13 40zM790 226l12-36 12 36z';
const CAPS =
	'M105 200l6-18 6 18-6-4zM123.5 207l4.5-14 4.5 14-4.5-3zM220.5 187l5.5-17 5.5 17-5.5-4z';

/** A round mark as path data, so a whole scatter of them is one element. */
const dot = (x: number, y: number, r: number) =>
	`M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0z`;

const path = (d: string, fill: string, opacity = 1) =>
	`<path fill="${fill}" d="${d}"${opacity < 1 ? ` opacity="${opacity}"` : ''}/>`;
const circle = (cx: number, cy: number, r: number, fill: string, opacity = 1) =>
	`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"${opacity < 1 ? ` opacity="${opacity}"` : ''}/>`;

/** The view box every picture is drawn in. */
export const WEATHER_VIEW_BOX = '0 0 256 296';

/** The inner markup of the picture for a WMO weather code. */
export function weatherArt(code: number, phase: SkyPhase): string {
	const kind: WeatherKind = weatherKind(code);
	const night = phase === 'night';
	const low = phase === 'dawn' || phase === 'dusk';
	const grey = kind !== 'clear' && kind !== 'partly';
	const dayHill = night ? 'night' : phase === 'dusk' ? 'dusk' : 'day';
	const snow = kind === 'snow';
	const wet = kind === 'rain' || kind === 'storm';
	const sunX = low ? 84 : 176;
	const sunY = low ? 172 : 104;
	const random = scatter(kind.length * 97 + phase.length * 13 + 5);

	const SKY = 'M-1200-900h2656v1196H-1200z';
	let art = `<path fill="${token(`sky-${phase}`)}" d="${SKY}"/>`;
	// An overcast sky is the same sky with the colour washed out of it.
	if (grey && !night) {
		art += path(SKY, token('sky-flake'), 0.3);
		art += path(SKY, token('ground-day'), wet ? 0.4 : 0.18);
	}
	if (night && !grey) {
		let stars = '';
		for (let i = 0; i < 70; i++) {
			const x = Math.round(random() * 1000 - 372);
			const y = Math.round(random() * 170);
			stars += dot(x, y, Math.round((0.7 + random() * 1.3) * 10) / 10);
		}
		art += path(stars, token('accent-glow'));
	}
	if (!wet && !(grey && kind !== 'fog' && night)) {
		const halo = night ? token('sky-night-2') : token('accent-glow');
		art += circle(sunX, sunY, 70, halo, grey ? 0.16 : 0.3);
		art += circle(sunX, sunY, 50, halo, grey ? 0.28 : 0.55);
		art += night
			? path(`M${sunX + 6} ${sunY - 30}a31 31 0 1 0 25 43a26 26 0 0 1-25-43z`, token('accent-glow'))
			: circle(sunX, sunY, 31, grey ? token('accent-glow') : token('accent'));
	}
	if (!grey && !night)
		art += `<path fill="none" stroke="${token('ground-day')}" stroke-width="2" stroke-linecap="round" d="M94 58q6-7 10 0q5-7 10 0M120 72q4-5 7 0q4-5 7 0"/>`;

	art += path(FAR_HILL, token(snow && !night ? 'sky-flake' : `hill-${dayHill}`), snow ? 0.92 : 1);
	art += path(NEAR_HILL, token(snow && !night ? 'sky-flake' : `hill-${dayHill}-2`));
	if (wet && !night) {
		art += path(FAR_HILL, token('ground-day'), 0.3);
		art += path(NEAR_HILL, token('ground-day'), 0.4);
	}
	const ground = token(groundToken(phase));
	// Snow turns the hills white, so the dark ground, and what stands on it, is higher to keep the
	// text on it, also in the low window of a phone.
	const raised = (shapes: string) =>
		snow ? `<g transform="translate(0 -36)">${shapes}</g>` : shapes;
	let standing = path(TREES, ground);
	if (snow) standing += path(CAPS, token('sky-flake'), night ? 0.7 : 1);
	if (night || low)
		standing += `<g transform="translate(166 190) scale(1.25)"><path fill="${ground}" d="M-3 10L13-4l16 14v18H-3z"/><path fill="${token('accent')}" d="M4 13h7v7H4zM15 13h7v7h-7z"/></g>`;
	art += raised(standing);
	if (kind === 'fog') {
		for (const [x, y, width] of [
			[-20, 120, 170],
			[-330, 132, 220],
			[320, 128, 200],
			[-300, 184, 230],
			[360, 182, 210],
			[90, 146, 190],
			[-10, 172, 150],
			[70, 198, 210],
		])
			art += `<rect x="${x}" y="${y}" width="${width}" height="13" rx="6.5" fill="${token(night ? 'sky-night-2' : 'sky-flake')}" opacity=".82"/>`;
	}
	if (kind === 'storm') art += path('M150 108l-26 42h18l-12 36 36-48h-19l14-30z', token('accent'));

	const cloud = (x: number, y: number, scale: number, dark: boolean, opacity = 1) => {
		const fill = night ? token('sky-night-2') : token(dark ? 'ground-day' : 'sky-flake');
		return `<g class="drift" transform="translate(${x} ${y}) scale(${scale})">${path(CLOUD, fill, dark && !night ? opacity * 0.75 : opacity)}</g>`;
	};
	if (kind === 'partly')
		art +=
			cloud(42, 82, 1.14, false) +
			cloud(168, 44, 0.64, false, 0.75) +
			cloud(-210, 60, 0.9, false, 0.9) +
			cloud(390, 96, 1, false, 0.85);
	else if (kind !== 'clear' && kind !== 'fog')
		art +=
			cloud(118, 38, 1.7, wet) +
			cloud(14, 50, 1.75, wet) +
			cloud(92, 76, 1.35, kind === 'storm', snow ? 0.95 : 1) +
			cloud(-170, 44, 1.6, wet) +
			cloud(-340, 70, 1.4, wet) +
			cloud(300, 48, 1.5, wet) +
			cloud(470, 74, 1.5, wet);

	const streaks = (count: number, length: number, width: number, opacity: number) => {
		let lines = '';
		// Four view boxes wide: the same density on both sides of the middle.
		for (let i = 0; i < count * 4; i++) {
			const x = ((i * 53) % 1048) - 393;
			const y = 108 + ((i * 37) % 150);
			lines += `M${x} ${y}l${-length * 0.28} ${length}`;
		}
		return `<path class="fall" fill="none" d="${lines}" stroke="${token('sky-flake')}" stroke-width="${width}" stroke-linecap="round" opacity="${opacity}"/>`;
	};
	if (kind === 'drizzle') art += streaks(20, 9, 1.8, 0.8);
	if (kind === 'rain') art += streaks(38, 19, 2.3, 0.75);
	if (kind === 'storm') art += streaks(34, 22, 2.3, 0.55);
	if (snow) {
		let flakes = '';
		for (let i = 0; i < 184; i++)
			flakes += dot(((i * 67 + 11) % 1024) - 384, 84 + ((i * 41) % 142), 1.5 + (i % 4) * 0.7);
		art += `<path class="fall" fill="${token('sky-flake')}" d="${flakes}"/>`;
	}
	return art + raised(path(FRONT, ground));
}
