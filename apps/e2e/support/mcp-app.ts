import { expect, type Page } from '@playwright/test';
import { api } from './fixtures.ts';

/** A kind of thing a key can be given, as `GET /api/v1/mcp/areas` lists it. */
interface Thing {
	id: string;
	changes?: boolean;
	risk?: string;
	removes?: boolean;
}

/**
 * Turns AI apps on and makes an app key that may read and suggest every everyday thing (no
 * deleting, nothing risky, no admin settings). It asks the server, not the page: the pictures
 * need a key, not the way to one, which the e2e tests cover. The key belongs to the family
 * `page` is signed in to.
 */
export async function createAiAppKey(page: Page, name: string): Promise<string> {
	await api(page, 'POST', '/api/v1/actions/core.setMcpEnabled', { enabled: true });
	const { areas } = (await api(page, 'GET', '/api/v1/mcp/areas')) as {
		areas: { admin?: boolean; things: Thing[] }[];
	};
	const grants = Object.fromEntries(
		areas
			.filter((area) => !area.admin)
			.flatMap((area) => area.things)
			.filter((thing) => !thing.risk && !thing.removes)
			.map((thing) => [thing.id, thing.changes === false ? 'read' : 'propose']),
	);
	const made = await api(page, 'POST', '/api/v1/mcp/tokens', {
		name,
		scope: 'read_write',
		grants,
		expiresInDays: 30,
	});
	const secret = /famos_[\w-]+/.exec(JSON.stringify(made))?.[0] ?? '';
	expect(secret).toMatch(/^famos_/);
	return secret;
}

/** One tool call on the family's MCP endpoint, the way an AI app makes it. */
export async function callTool(
	url: string,
	secret: string,
	name: string,
	args: unknown,
): Promise<string> {
	const res = await fetch(`${url}/mcp`, {
		method: 'POST',
		headers: {
			'content-type': 'application/json',
			accept: 'application/json, text/event-stream',
			authorization: `Bearer ${secret}`,
		},
		body: JSON.stringify({
			jsonrpc: '2.0',
			id: 1,
			method: 'tools/call',
			params: { name, arguments: args },
		}),
	});
	const text = await res.text();
	if (!res.ok) throw new Error(`${name} → ${res.status}`);
	return text;
}
