import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { silentLogger } from '@famos/adapters/runtime';
import type { Logger } from '@famos/sdk';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.ts';
import { createHttpApp } from '../src/http/app.ts';
import { APP_VERSION, migrate, openRuntime, type Runtime } from '../src/runtime.ts';
import { fastPasswordHasher } from './fast-password.ts';
import { discoverSourceExtensions } from './support/extensions.ts';

const extensions = await discoverSourceExtensions();
const BASE = 'http://localhost:3000';

/** Lines the app's logger got, as `level message`. */
const lines: string[] = [];
const recording: Logger = {
	...silentLogger,
	debug: () => {},
	info: (_o, msg) => void lines.push(`info ${msg}`),
	warn: (_o, msg) => void lines.push(`warn ${msg}`),
	error: (_o, msg) => void lines.push(`error ${msg}`),
	child: () => recording,
};

let runtime: Runtime;
let app: ReturnType<typeof createHttpApp>;

beforeEach(async () => {
	lines.length = 0;
	const dataDir = await mkdtemp(join(tmpdir(), 'famos-address-'));
	const config = await loadConfig({ FAMOS_DATA_DIR: dataDir, FAMOS_BASE_URL: BASE });
	runtime = openRuntime(config, {
		extensions,
		logger: recording,
		passwordHasher: fastPasswordHasher,
	});
	await migrate(runtime);
	await runtime.kernel.start();
	app = createHttpApp({
		kernel: runtime.kernel,
		ai: runtime.ai,
		webPush: runtime.webPush,
		telegram: runtime.telegram,
		email: runtime.email,
		backups: runtime.backups,
		backupsDir: runtime.config.backupsDir,
		backupSchedule: runtime.config.backup,
		identity: runtime.identity,
		knownDevices: runtime.knownDevices,
		logger: silentLogger,
		trustedOrigins: [BASE],
		appVersion: APP_VERSION,
		secureCookies: false,
		trustedProxies: ['127.0.0.1'],
	});
});
afterEach(() => runtime.close());

let ip = 0;
async function call(method: string, path: string, body?: unknown, cookie?: string, origin = BASE) {
	const res = await app.request(`${BASE}${path}`, {
		method,
		headers: {
			origin,
			'x-forwarded-for': `10.3.0.${++ip}`,
			...(body !== undefined && { 'content-type': 'application/json' }),
			...(cookie && { cookie }),
		},
		...(body !== undefined && { body: JSON.stringify(body) }),
	});
	const text = await res.text();
	return {
		status: res.status,
		body: text && res.headers.get('content-type')?.includes('json') ? JSON.parse(text) : null,
		cookie: res.headers
			.getSetCookie()
			.map((c) => c.split(';')[0])
			.join('; '),
	};
}

describe('opening FamilyOS at another address', () => {
	it('names the address the family must use, before anyone signs in', async () => {
		expect((await call('GET', '/api/v1/core/setup')).body).toMatchObject({ address: BASE });
	});

	it('refuses sign-in from another origin with the code the app tells apart', async () => {
		const created = await call('POST', '/api/v1/core/setup', {
			displayName: 'Parent',
			email: 'parent@example.com',
			password: 'correct horse battery',
			locale: 'en',
			setupCode: runtime.config.setupCode,
		});
		expect(created.status).toBe(201);
		const credentials = { email: 'parent@example.com', password: 'correct horse battery' };
		const wrong = await call(
			'POST',
			'/api/auth/sign-in/email',
			credentials,
			'famos_device=earlier-visit',
			'http://192.168.1.20:8123',
		);
		expect(wrong.status).toBe(403);
		expect(wrong.body).toMatchObject({ code: 'INVALID_ORIGIN' });
		expect(lines).toContain('error Invalid origin: http://192.168.1.20:8123');
		expect((await call('POST', '/api/auth/sign-in/email', credentials)).status).toBe(200);
	});
});
