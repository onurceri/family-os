import {
	API_TOKEN_DEFAULT_DAYS,
	API_TOKEN_MAX_DAYS,
	ApiTokenSchema,
	CORE_CAPABILITIES,
	type Kernel,
	presentApiToken,
} from '@famos/core';
import { AgentGrantsSchema, type AnyActionDefinition } from '@famos/sdk';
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
	 * What it allows per thing (`calendar.events`, a part such as `homeassistant.climate`); a
	 * thing it does not name stays closed. Left out, every everyday thing gets what the scope
	 * allows.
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
const ThingSchema = z.object({
	/** What a key's `grants` name: a thing (`calendar.events`) or a part (`homeassistant.light`). */
	id: z.string(),
	/** Its name and a line on what it covers, as translation keys. */
	label: z.string(),
	what: z.string().nullable(),
	/** A high-risk thing opens only by name, and only to suggest. */
	risk: z.enum(['high']).nullable(),
	/** Deleting and removing in the area: shown as one switch. */
	removes: z.boolean(),
	/** Granted per input (a kind of thing in the home): the actions find the part themselves. */
	part: z.boolean(),
	/** Goes with every key (today's date, the key's own suggestions); nothing to choose. */
	always: z.boolean(),
	/** What it reads and changes, by translation keys; `direct` when a change may apply at once. */
	reads: z.array(z.string()),
	changes: z.array(z.object({ title: z.string(), direct: z.boolean() })),
});
const AreaSchema = z.object({
	/** The extension's id. */
	id: z.string(),
	/** For core, the group its things are shown in (`displays`); null for an extension. */
	group: z.string().nullable(),
	/** Every change in it needs an admin's permission. */
	admin: z.boolean(),
	/** How far the family lets the AI into the area at all (Settings → AI). */
	aiAccess: z.enum(['off', 'local', 'any']),
	things: z.array(ThingSchema),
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
		const titleOf = (a: AnyActionDefinition) => a.draftTitle ?? a.title;
		const critical = new Set(
			kernel.registry.capabilities.filter((cap) => cap.critical === true).map((cap) => cap.id),
		);
		const list = kernel.registry.extensions
			.filter((e) => e.id === 'core' || kernel.features.isOn(e.id))
			.flatMap((e) => {
				const offered = e.actions.filter(
					(a) =>
						a.ai &&
						a.ai.digest === undefined &&
						a.agent?.never === undefined &&
						!a.ai.conversationOnly,
				);
				const things = (e.ai?.grants ?? []).map((part) => {
					const mine = offered.filter((a) =>
						part.actions ? part.actions.includes(a.id) : a.ai?.thing === part.id,
					);
					const reads = mine.filter((a) => a.readOnly);
					const changes = mine.filter((a) => !a.readOnly);
					return {
						group: part.group ?? null,
						admin:
							changes.length > 0 &&
							changes.every((a) => a.requires !== undefined && critical.has(a.requires)),
						thing: {
							id: part.id,
							label: part.label,
							what: part.what ?? null,
							risk: part.risk ?? null,
							removes: part.removes === true,
							part: part.actions !== undefined,
							always: e.id === 'core' && mine.length > 0 && changes.length === 0,
							reads: reads.map((a) => a.ai?.label ?? a.title),
							// A whole and a partial change of the same thing read the same to a person:
							// listed once, at once only when both may be.
							changes: [...new Set(changes.map(titleOf))].map((title) => ({
								title,
								direct: changes
									.filter((a) => titleOf(a) === title)
									.every((a) => a.ai?.direct === true),
							})),
						},
					};
				});
				const groups = [...new Set(things.map((t) => t.group))];
				return groups.flatMap((group) => {
					const inGroup = things.filter(
						(t) => t.group === group && t.thing.reads.length + t.thing.changes.length > 0,
					);
					if (inGroup.length === 0) return [];
					return [
						{
							id: e.id,
							group,
							// Only admins change it (a critical capability), or every thing in it is
							// one a key opens only to suggest, as for the family's settings.
							admin: inGroup.every((t) => t.admin || t.thing.risk === 'high'),
							aiAccess: kernel.aiAreas.access(e.id),
							things: inGroup.map((t) => t.thing),
						},
					];
				});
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
