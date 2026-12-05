import type { ShareWords } from './share.js';

/**
 * The picture card of a shared event: a PNG drawn in the browser, so it needs no server and looks
 * the same in every chat. The colours and faces are the theme's, read from the page; the card is
 * drawn at twice its size so it stays sharp on phones.
 */

const WIDTH = 540;
const SCALE = 2;
const PAD = 36;
const BAND = 150;

/** Splits text into lines no wider than `width`; the last kept line ends in an ellipsis. */
export function wrapText(
	text: string,
	width: number,
	measure: (text: string) => number,
	maxLines: number,
): string[] {
	const lines: string[] = [];
	let line = '';
	for (const word of text.split(/\s+/).filter(Boolean)) {
		const next = line ? `${line} ${word}` : word;
		if (measure(next) <= width || !line) {
			line = next;
			continue;
		}
		lines.push(line);
		line = word;
	}
	if (line) lines.push(line);
	if (lines.length <= maxLines) return lines;
	const kept = lines.slice(0, maxLines);
	let last = `${kept[maxLines - 1]}…`;
	while (measure(last) > width && last.length > 1) last = `${last.slice(0, -2)}…`;
	kept[maxLines - 1] = last;
	return kept;
}

/** The theme's values the card uses, read from the page. */
export interface CardLook {
	accent: string;
	onAccent: string;
	surface: string;
	ink: string;
	inkSoft: string;
	line: string;
	font: string;
	serif: string;
}

/** The card's palette: the theme's day or night colours, whichever the page shows now. */
export type CardMode = 'day' | 'night';

/**
 * The theme's values in `mode`. The page's night class is set for the read and put back at once,
 * in the same task, so nothing on screen changes; the theme pack's own night colours apply.
 */
export function pageLook(mode: CardMode): CardLook {
	const root = document.documentElement;
	const was = root.classList.contains('dark');
	root.classList.toggle('dark', mode === 'night');
	const style = getComputedStyle(root);
	const read = new Map<string, string>();
	for (const name of [
		'--accent',
		'--on-accent',
		'--surface',
		'--ink',
		'--ink-soft',
		'--line',
		'--font-family',
		'--font-family-serif',
		'--style-font-serif',
	])
		read.set(name, style.getPropertyValue(name).trim());
	root.classList.toggle('dark', was);
	const value = (name: string) => read.get(name) ?? '';
	const font = value('--font-family') || 'sans-serif';
	return {
		accent: value('--accent'),
		onAccent: value('--on-accent'),
		surface: value('--surface'),
		ink: value('--ink'),
		inkSoft: value('--ink-soft'),
		line: value('--line'),
		font,
		serif: value('--font-family-serif') || value('--style-font-serif') || font,
	};
}

function clockIcon(c: CanvasRenderingContext2D, x: number, y: number) {
	c.beginPath();
	c.arc(x + 10, y, 9, 0, Math.PI * 2);
	c.moveTo(x + 10, y - 5);
	c.lineTo(x + 10, y);
	c.lineTo(x + 14, y + 3);
	c.stroke();
}

function pinIcon(c: CanvasRenderingContext2D, x: number, y: number) {
	c.beginPath();
	c.moveTo(x + 10, y + 10);
	c.bezierCurveTo(x + 2, y + 2, x + 1, y - 2, x + 1, y - 4);
	c.arc(x + 10, y - 4, 9, Math.PI, 0);
	c.bezierCurveTo(x + 19, y - 2, x + 18, y + 2, x + 10, y + 10);
	c.moveTo(x + 13, y - 4);
	c.arc(x + 10, y - 4, 3, 0, Math.PI * 2);
	c.stroke();
}

/** Draws the card and gives it as a PNG file. */
export async function drawCard(
	words: ShareWords,
	footer: string,
	fileName: string,
	look: CardLook,
): Promise<File> {
	const canvas = document.createElement('canvas');
	const c = canvas.getContext('2d');
	if (!c) throw new Error('No canvas');
	const inner = WIDTH - PAD * 2;
	const font = (weight: number, size: number, face = look.font, italic = false) =>
		`${italic ? 'italic ' : ''}${weight} ${size}px ${face}`;
	const measureWith = (f: string) => (text: string) => {
		c.font = f;
		return c.measureText(text).width;
	};

	// A face nothing on the page uses yet is not loaded; a card drawn before it would use a fallback.
	const dayFont = font(400, 104, look.serif, true);
	await Promise.all(
		[dayFont, font(800, 38), font(500, 24)].map((f) =>
			document.fonts?.load(f, words.title).catch(() => []),
		),
	);
	const titleFont = font(800, 38);
	const lineFont = font(500, 24);
	const title = wrapText(words.title, inner, measureWith(titleFont), 3);
	const rows: { icon: 'clock' | 'pin'; lines: string[] }[] = [];
	if (words.time) rows.push({ icon: 'clock', lines: [words.time] });
	if (words.place)
		rows.push({ icon: 'pin', lines: wrapText(words.place, inner - 36, measureWith(lineFont), 2) });
	const rowLines = rows.reduce((n, r) => n + r.lines.length, 0);
	const height = BAND + PAD + title.length * 46 + 14 + rowLines * 34 + 24 + 1 + 18 + 6 + PAD;

	canvas.width = WIDTH * SCALE;
	canvas.height = height * SCALE;
	c.scale(SCALE, SCALE);
	c.textBaseline = 'alphabetic';

	c.fillStyle = look.surface;
	c.fillRect(0, 0, WIDTH, height);
	c.fillStyle = look.accent;
	c.fillRect(0, 0, WIDTH, BAND);

	// The date block: the day large in the serif, the weekday and month beside it.
	c.fillStyle = look.onAccent;
	c.font = dayFont;
	c.fillText(words.day, PAD, 112);
	const dayWidth = c.measureText(words.day).width;
	c.font = font(800, 22);
	if ('letterSpacing' in c) c.letterSpacing = '3px';
	c.fillText(words.weekday.toLocaleUpperCase(), PAD + dayWidth + 22, 72);
	if ('letterSpacing' in c) c.letterSpacing = '0px';
	c.font = font(700, 26);
	c.fillText(words.monthYear, PAD + dayWidth + 22, 106);

	let y = BAND + PAD + 30;
	c.fillStyle = look.ink;
	c.font = titleFont;
	for (const line of title) {
		c.fillText(line, PAD, y);
		y += 46;
	}
	y += 14 - 46 + 34;
	c.font = lineFont;
	c.lineWidth = 2;
	c.lineCap = 'round';
	c.lineJoin = 'round';
	for (const row of rows) {
		c.strokeStyle = look.inkSoft;
		if (row.icon === 'clock') clockIcon(c, PAD, y - 8);
		else pinIcon(c, PAD, y - 8);
		c.fillStyle = look.ink;
		for (const line of row.lines) {
			c.fillText(line, PAD + 36, y);
			y += 34;
		}
	}
	y += 24 - 34 + 8;
	c.fillStyle = look.line;
	c.fillRect(PAD, y, inner, 1);
	y += 18 + 18;
	c.fillStyle = look.inkSoft;
	c.font = font(500, 18);
	c.fillText(footer, PAD, y);

	const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
	if (!blob) throw new Error('No picture');
	return new File([blob], fileName, { type: 'image/png' });
}
