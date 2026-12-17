import {
	API_TOKEN_DEFAULT_DAYS,
	API_TOKEN_MAX_DAYS,
	ApiTokenSchema,
	CORE_CAPABILITIES,
	type Kernel,
	presentApiToken,
} from '@famos/core';
import { AgentGrantsSchema } from '@famos/sdk';
import { createRoute, type OpenAPIHono, z } from '@hono/zod-openapi';
import type { AppEnv } from './env.ts';
import { errorResponses } from './errors.ts';
import { json, requirePerson } from './route-kit.ts';

/**
 * Personal API tokens for AI apps. A token's secret is shown once and an action's answer is kept
 * for replays, so creating one is a route that calls the service directly and records itself in
 * the audit log. Revoking a token and the MCP switch are actions (`core.revokeApiToken`,
 * `core.setMcpEnabled`). A member manages their own tokens; an admin can list and revoke
 * everyone's.
 */
const base = { tags: ['mcp'], security: [{ session: [] }] };

const CreateInputSchema = z.object({
	name: z.string().trim().min(1).max(60),
	scope: z.enum(['read', 'read_write']),
	/**
	 * What it allows per area (an extension id, or a part such as `homeassistant.climate`); an
	 * area it does not name stays closed. Left out, every area gets what the scope allows.
	 */
	grants: AgentGrantsSchema.optional(),
	/** Days until it stops working; default 90, at most 365. */
	expiresInDays: z.number().int().min(1).max(API_TOKEN_MAX_DAYS).default(API_TOKEN_DEFAULT_DAYS),
});
const CreatedSchema = z.object({
	/** The token itself. Shown once; only its hash is kept. */
	secret: z.string(),
	token: ApiTokenSchema,
});
const AreaSchema = z.object({
	/** The extension's id: what a key's `grants` name. */
	id: z.string(),
	/** It has something to read, to change, and changes a key may apply at once. */
	reads: z.boolean(),
	changes: z.boolean(),
	direct: z.boolean(),
	/** How far the family lets the AI into the area at all (Settings → AI). */
	aiAccess: z.enum(['off', 'local', 'any']),
	/** Parts granted one by one (a thermostat, the lights); empty when the area is granted whole. */
	parts: z.array(
		z.object({ id: z.string(), label: z.string(), risk: z.enum(['high']).nullable() }),
	),
});

const McpSettingsSchema = z.object({
	/** Whether the MCP endpoint answers at all. */
	enabled: z.boolean(),
	/** Whether the caller may create tokens. */
	canCreateTokens: z.boolean(),
});

export function mountApiTokenRoutes(app: OpenAPIHono<AppEnv>, kernel: Kernel): void {
	const members = async () =>
		new Map((await kernel.ctx.family.members()).map((m) => [m.id as string, m.displayName]));
	const list = createRoute({
		...base,
		method: 'get',
		path: '/api/v1/mcp/tokens',
		operationId: 'mcp.listTokens',
		summary: 'My API tokens (never the secrets); admins can list everyone’s with all=true',
		request: { query: z.object({ all: z.enum(['true', 'false']).optional() }) },
		responses: {
			200: { description: 'Tokens', ...json(z.object({ tokens: z.array(ApiTokenSchema) })) },
			...errorResponses,
		},
	});
	app.openapi(list, async (c) => {
		const all = c.req.valid('query').all === 'true';
		const tokens = await kernel.apiTokens.list(requirePerson(c), { all });
		const names = all ? await members() : null;
		return c.json({ tokens: tokens.map((t) => presentApiToken(t, names)) }, 200);
	});

	const create = createRoute({
		...base,
		method: 'post',
		path: '/api/v1/mcp/tokens',
		operationId: 'mcp.createToken',
		summary: 'Create an API token for an AI app; the secret is shown once',
		request: {
			body: { content: { 'application/json': { schema: CreateInputSchema } }, required: true },
		},
		responses: { 201: { description: 'Created', ...json(CreatedSchema) }, ...errorResponses },
	});
	app.openapi(create, async (c) => {
		const actor = requirePerson(c);
		const created = await kernel.apiTokens.create(actor, c.req.valid('json'));
		await kernel.audit.record(actor, 'mcp.createToken', created.token.id);
		return c.json({ secret: created.secret, token: presentApiToken(created.token, null) }, 201);
	});

	const areas = createRoute({
		...base,
		method: 'get',
		path: '/api/v1/mcp/areas',
		operationId: 'mcp.listAreas',
		summary: 'The areas a new key may open to an agent, and how far each can go',
		responses: {
			200: { description: 'Areas', ...json(z.object({ areas: z.array(AreaSchema) })) },
			...errorResponses,
		},
	});
	app.openapi(areas, async (c) => {
		requirePerson(c);
		const list = kernel.registry.extensions
			.filter((e) => e.id === 'core' || kernel.features.isOn(e.id))
			.flatMap((e) => {
				// Core's own reads (today's date, one's own suggestions) go with every key; what a key
				// opens of core is the person's own settings.
				const open = e.actions.filter(
					(a) =>
						a.ai &&
						a.ai.digest === undefined &&
						a.agent === undefined &&
						(e.id !== 'core' || (a.ai.agentsOnly === true && !a.readOnly)),
				);
				const reads = open.some((a) => a.readOnly);
				const changes = open.some((a) => !a.readOnly && !a.ai?.conversationOnly);
				if (!reads && !changes) return [];
				return [
					{
						id: e.id,
						reads,
						changes,
						direct: open.some((a) => !a.readOnly && a.ai?.direct === true),
						aiAccess: kernel.aiAreas.access(e.id),
						parts: (e.ai?.grants ?? []).map((part) => ({
							id: part.id,
							label: part.label,
							risk: part.risk ?? null,
						})),
					},
				];
			});
		return c.json({ areas: list }, 200);
	});

	const settings = createRoute({
		...base,
		method: 'get',
		path: '/api/v1/mcp/settings',
		operationId: 'mcp.getSettings',
		summary: 'Whether the MCP endpoint is on, and whether I may create tokens',
		responses: { 200: { description: 'Settings', ...json(McpSettingsSchema) }, ...errorResponses },
	});
	app.openapi(settings, async (c) => {
		const actor = requirePerson(c);
		return c.json(
			{
				enabled: await kernel.apiTokens.isEnabled(),
				canCreateTokens: kernel.access.can(actor, CORE_CAPABILITIES.mcpUse.id),
			},
			200,
		);
	});
}
