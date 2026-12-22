import {
	type Actor,
	type Clock,
	type DbExecutor,
	defineAction,
	defineJob,
	defineRoute,
	type ExtensionContext,
	type FamilySettings,
	FamosError,
	type IdGenerator,
	isSameOriginPath,
	type JobContext,
	type JobQueue,
	type Logger,
	memberBehind,
	NotificationGroupSchema,
	type NotificationMessage,
	type NotifyRequest,
	NotifyRequestSchema,
	type NotifyWhen,
	NotifyWhenSchema,
	personPresent,
} from '@famos/sdk';
import {
	addDays,
	dateLocale,
	epochOf,
	formatClock,
	formatDate,
	formatTime,
	IsoTimeSchema,
	zoned,
} from '@famos/time';
import { z } from 'zod';
import type { Access } from './access.ts';
import { CORE_CAPABILITIES } from './core-capabilities.ts';
import { notificationCreated, notificationRead } from './core-events.ts';
import { stillWaiting, WAITING_KIND } from './draft-notices.ts';
import { type Features, ownerOf } from './features.ts';
import type { Registry } from './registry.ts';
import type { CoreTables, NotificationsTable } from './tables.ts';

/**
 * Notifications. `core.notify` writes one in-app row per recipient and enqueues one
 * `core.deliver` job per enabled, available channel (a kind only for those who ask for it,
 * `optIn`, skips a recipient who switched on no channel for it); `core.deliver` renders the text
 * in the recipient's language, waits out quiet hours, and calls the channel. Titles and bodies are
 * family content: they are never logged.
 */
export type Translate = (locale: string, key: string, params?: Record<string, unknown>) => string;

export const defaultTranslate: Translate = (_locale, key) => key;

/** The words a key lists in every installed language (see `ExtensionContext.vocabulary`). */
export type Vocabulary = (key: string) => readonly string[];

export const noVocabulary: Vocabulary = () => [];

/* ───────────────────────── Preferences ───────────────────────── */

export const NotificationPrefsSchema = z.object({
	/** Per kind, per channel id: on or off. Missing entries follow the kind's defaults. */
	kinds: z.record(z.string(), z.record(z.string(), z.boolean())),
	/** No pushes in this window (family time zone); it may cross midnight. */
	quietHours: z.object({ start: IsoTimeSchema, end: IsoTimeSchema }).nullable(),
});
export type NotificationPrefs = z.infer<typeof NotificationPrefsSchema>;

const EMPTY_PREFS: NotificationPrefs = { kinds: {}, quietHours: null };

async function readPrefs(db: DbExecutor, memberId: string): Promise<NotificationPrefs> {
	const row = await db
		.withTables<CoreTables>()
		.selectFrom('core_notification_prefs')
		.select('prefs')
		.where('member_id', '=', memberId)
		.executeTakeFirst();
	if (!row) return EMPTY_PREFS;
	const parsed = NotificationPrefsSchema.safeParse(JSON.parse(row.prefs));
	return parsed.success ? parsed.data : EMPTY_PREFS;
}

/**
 * A way to reach people outside the app, as the delivery sees it: the host's own channels
 * (which need nothing of the job) and the installed extensions' (each bound to its extension's
 * own contexts, so its tables, secrets and network apply).
 */
export interface BoundChannel {
	readonly id: string;
	/** i18n key shown in preferences. */
	readonly label: string;
	/** i18n key for a member who cannot be reached through it, if any. */
	readonly hint?: string;
	/** Whether it is on for a kind that names no default channels. */
	readonly onByDefault: boolean;
	isAvailableFor(memberId: string): Promise<boolean>;
	send(ctx: JobContext, memberId: string, message: NotificationMessage): Promise<'sent' | 'gone'>;
}

type KindDefaults = {
	defaultChannels?: readonly string[] | undefined;
	optIn?: boolean | undefined;
};

/** Whether a channel is switched on for a kind: the member's choice, else the kind's default. */
function channelEnabled(
	prefs: NotificationPrefs,
	kind: KindDefaults & { id: string },
	channel: Pick<BoundChannel, 'id' | 'onByDefault'>,
): boolean {
	const chosen = prefs.kinds[kind.id]?.[channel.id];
	if (chosen !== undefined) return chosen;
	return defaultOn(kind, channel);
}

/**
 * A kind only for those who ask for it starts with every channel off; a kind that names its
 * default channels decides alone; otherwise each channel says.
 */
const defaultOn = (kind: KindDefaults, channel: Pick<BoundChannel, 'id' | 'onByDefault'>) => {
	if (kind.optIn) return false;
	return kind.defaultChannels ? kind.defaultChannels.includes(channel.id) : channel.onByDefault;
};

const minutesOf = (time: string) => {
	const [h, m] = time.split(':');
	return Number(h) * 60 + Number(m);
};

/** When quiet hours end, if `now` is inside them (the window may cross midnight). */
export function quietUntil(
	quiet: NotificationPrefs['quietHours'],
	now: number,
	timeZone: string,
): number | null {
	if (!quiet) return null;
	const start = minutesOf(quiet.start);
	const end = minutesOf(quiet.end);
	if (start === end) return null;
	const local = zoned(now, timeZone);
	const minute = local.hour * 60 + local.minute;
	const crosses = start > end;
	const inside = crosses ? minute >= start || minute < end : minute >= start && minute < end;
	if (!inside) return null;
	const today = local.toPlainDate().toString();
	const endDate = crosses && minute >= start ? addDays(today, 1) : today;
	// Never schedule at or before now (a skipped hour on a DST day): that would loop.
	return Math.max(epochOf(endDate, quiet.end, timeZone), now + 60_000);
}

/* ───────────────────────── Producer side ───────────────────────── */

const NOTIFY_JOB = 'core.notify';
const DELIVER_JOB = 'core.deliver';

/** The jobs that carry a notification already written to the people it is for. */
export const NOTIFICATION_JOBS = [NOTIFY_JOB, DELIVER_JOB] as const;

export interface Notifier {
	/** Validates a request and enqueues `core.notify` on `db` (pass the transaction in an action). */
	enqueue(db: DbExecutor, request: NotifyRequest): Promise<void>;
}

const NotifyPayloadSchema = NotifyRequestSchema.extend({
	/** Makes the job idempotent: a retried job never duplicates rows. */
	id: z.string(),
});

const DeliverPayloadSchema = z.object({ notificationId: z.string(), channel: z.string() });

export interface NotificationsDeps {
	db: DbExecutor;
	queue: JobQueue;
	clock: Clock;
	ids: IdGenerator;
	logger: Logger;
	/** The channels now: the host's, then those of the installed extensions that are on. */
	channels: () => readonly BoundChannel[];
	/** The family's public address, if it set one. */
	publicUrl?: string | undefined;
	translate: Translate;
	registry: () => Registry;
	access: () => Access;
	features: () => Features;
	/** Wakes the worker after jobs were enqueued outside a unit of work. */
	wake: () => void;
}

const ParamsSchema = z.record(z.string(), z.union([z.string(), z.number(), NotifyWhenSchema]));
type Region = Pick<FamilySettings, 'formatLocale' | 'hourCycle' | 'timeZone'>;

function writeWhen(when: NotifyWhen, locale: string, region: Region): string {
	if ('date' in when)
		return formatDate(when.date, locale, { day: 'numeric', month: 'short', year: 'numeric' });
	if ('time' in when) return formatClock(when.time, locale, region.hourCycle);
	return formatTime(when.at, when.timeZone ?? region.timeZone, locale, region.hourCycle);
}

/**
 * A stored text's parameters for one reader: its dates and times are written out only now, in
 * the reader's language with the family's region format, since readers may differ in language.
 */
function readParams(
	json: string | null,
	language: string,
	region: Region,
): Record<string, unknown> | undefined {
	if (json === null) return undefined;
	const locale = dateLocale(language, region.formatLocale, region.hourCycle);
	return Object.fromEntries(
		Object.entries(ParamsSchema.parse(JSON.parse(json))).map(([name, value]) => [
			name,
			typeof value === 'object' ? writeWhen(value, locale, region) : value,
		]),
	);
}

/** `path` on the family's public address, or null without one (or for something that is no path). */
export function absoluteLink(publicUrl: string | undefined, path: string | null): string | null {
	if (!publicUrl || !path || !isSameOriginPath(path, publicUrl)) return null;
	return `${publicUrl.replace(/\/+$/, '')}${path}`;
}

/**
 * Whether a channel can reach a member. A check that fails means "not available", logged
 * without details, and never stops the notification or the other channels.
 */
async function reachable(
	channel: BoundChannel,
	memberId: string,
	logger: Logger,
): Promise<boolean> {
	try {
		return await channel.isAvailableFor(memberId);
	} catch {
		logger.warn({ channel: channel.id, memberId }, 'notification channel check failed');
		return false;
	}
}

export function createNotifications(deps: NotificationsDeps) {
	const core = (db: DbExecutor) => db.withTables<CoreTables>();

	const notifier: Notifier = {
		async enqueue(db, request) {
			const parsed = NotifyRequestSchema.parse(request);
			if (!deps.registry().notificationKinds.has(parsed.kind))
				throw new Error(`Unknown notification kind "${parsed.kind}"`);
			if (parsed.to.capability && !deps.access().capability(parsed.to.capability))
				throw new Error(`Notification names unknown capability "${parsed.to.capability}"`);
			const now = deps.clock.now();
			await deps.queue.enqueue(
				db,
				NOTIFY_JOB,
				{ ...parsed, id: deps.ids.next('notify') },
				{
					maxAttempts: notify.maxAttempts,
					runAt: now + (parsed.delayMs ?? 0),
					...(parsed.dedupeKey && { dedupeKey: `notify:${parsed.kind}:${parsed.dedupeKey}` }),
				},
			);
		},
	};

	/* ───────────── Jobs ───────────── */

	const notify = defineJob({
		name: NOTIFY_JOB,
		payload: NotifyPayloadSchema,
		async handle(ctx, request) {
			const kind = deps.registry().notificationKinds.get(request.kind);
			if (!kind) return;
			// A turned-off extension says nothing; no rows either.
			if (!deps.features().isOn(ownerOf(kind.id))) return;
			// Decided during the delay: there is nothing left to wait for.
			if (
				request.kind === WAITING_KIND &&
				request.dedupeKey &&
				!(await stillWaiting(ctx.db, request.dedupeKey))
			)
				return;

			const active = await ctx.family.members();
			const wanted = new Set<string>(request.to.members ?? []);
			if (request.to.capability) {
				for (const m of active)
					if (deps.access().effective(m.roleId).has(request.to.capability)) wanted.add(m.id);
			}
			if (request.to.except) wanted.delete(request.to.except);
			const recipients = active.filter((m) => wanted.has(m.id)).map((m) => m.id);
			if (recipients.length === 0) return;

			// Channel lookups touch other tables on the one connection: do them before the transaction.
			const plan = new Map<string, string[]>();
			const channels = deps.channels();
			for (const memberId of recipients) {
				const prefs = await readPrefs(ctx.db, memberId);
				const use: string[] = [];
				for (const channel of channels) {
					if (
						channelEnabled(prefs, kind, channel) &&
						(await reachable(channel, memberId, ctx.logger))
					)
						use.push(channel.id);
				}
				// A kind only for those who ask needs a channel they switched on and still have: without
				// one the preferences page offers no switch, so an in-app row could not be turned off.
				if (kind.optIn && use.length === 0) continue;
				plan.set(memberId, use);
			}
			if (plan.size === 0) return;

			const dedupeKey = request.dedupeKey ?? `notify:${request.id}`;
			const created = await ctx.db.transaction().execute(async (trx) => {
				const made: string[] = [];
				for (const [memberId, use] of plan) {
					const id = ctx.ids.next('notification');
					const row: NotificationsTable = {
						id,
						member_id: memberId,
						kind: request.kind,
						title_key: request.title.key,
						title_params: request.title.params ? JSON.stringify(request.title.params) : null,
						body_key: request.body?.key ?? null,
						body_params: request.body?.params ? JSON.stringify(request.body.params) : null,
						url: request.url ?? null,
						source_kind: request.source?.kind ?? null,
						source_id: request.source?.id ?? null,
						dedupe_key: dedupeKey,
						created_at: ctx.clock.now(),
						read_at: null,
					};
					const result = await core(trx)
						.insertInto('core_notifications')
						.values(row)
						.onConflict((oc) => oc.doNothing())
						.executeTakeFirst();
					if (Number(result.numInsertedOrUpdatedRows ?? 0) === 0) continue;
					made.push(memberId);
					for (const channel of use) {
						await deps.queue.enqueue(
							trx,
							DELIVER_JOB,
							{ notificationId: id, channel },
							{ dedupeKey: `deliver:${id}:${channel}`, maxAttempts: deliver.maxAttempts },
						);
					}
				}
				return made;
			});
			for (const memberId of created) await ctx.events.emit(notificationCreated, { memberId });
			if (created.length > 0) deps.wake();
		},
	});

	const deliver = defineJob({
		name: DELIVER_JOB,
		payload: DeliverPayloadSchema,
		maxAttempts: 8,
		async handle(ctx, { notificationId, channel: channelId }) {
			const channel = deps.channels().find((c) => c.id === channelId);
			if (!channel) return;
			const row = await core(ctx.db)
				.selectFrom('core_notifications')
				.selectAll()
				.where('id', '=', notificationId)
				.executeTakeFirst();
			// Already seen in the app: a push would only repeat it.
			if (!row || row.read_at !== null) return;
			const member = await core(ctx.db)
				.selectFrom('core_members')
				.select(['locale', 'archived_at'])
				.where('id', '=', row.member_id)
				.executeTakeFirst();
			if (!member || member.archived_at !== null) return;
			// Things may have changed since it was queued: the feature turned off, the channel switched off.
			const kind = deps.registry().notificationKinds.get(row.kind);
			if (!kind || !deps.features().isOn(ownerOf(row.kind))) return;

			const family = await ctx.family.settings();
			const prefs = await readPrefs(ctx.db, row.member_id);
			if (!channelEnabled(prefs, kind, channel)) return;
			const until = quietUntil(prefs.quietHours, ctx.clock.now(), family.timeZone);
			if (until !== null) {
				await deps.queue.enqueue(
					ctx.db,
					DELIVER_JOB,
					{ notificationId, channel: channelId },
					{
						runAt: until,
						dedupeKey: `deliver:${notificationId}:${channelId}:q${until}`,
						maxAttempts: deliver.maxAttempts,
					},
				);
				return;
			}

			const locale = member.locale ?? family.locale;
			const outcome = await channel.send(ctx, row.member_id, {
				title: deps.translate(locale, row.title_key, readParams(row.title_params, locale, family)),
				body: row.body_key
					? deps.translate(locale, row.body_key, readParams(row.body_params, locale, family))
					: null,
				url: row.url,
				link: absoluteLink(deps.publicUrl, row.url),
				tag: row.id,
				...(row.source_kind !== null &&
					row.source_id !== null && { source: { kind: row.source_kind, id: row.source_id } }),
			});
			if (outcome === 'gone')
				ctx.logger.info(
					{ channel: channelId, memberId: row.member_id },
					'notification channel gone',
				);
		},
	});

	/* ───────────── Actions ───────────── */

	const requireMember = (actor: Actor) => {
		if (!personPresent(actor)) throw new FamosError('forbidden', 'Only members can do this');
		return actor.memberId;
	};

	const roleOf = (actor: Actor) => (actor.kind === 'member' ? actor.roleId : '');

	const markRead = defineAction({
		id: 'core.markNotificationsRead',
		draftTitle: 'app:draft_title_mark_notifications_read',
		ai: {
			agentsOnly: true,
			thing: 'core.myNotifications',
			addressToMember: true,
			description: 'Mark notifications as read',
		},
		title: 'Mark notifications as read',
		input: z.object({ ids: z.array(z.string()).max(500).optional() }),
		output: z.object({ ok: z.literal(true) }),
		requires: CORE_CAPABILITIES.notificationsReceive.id,
		approval: 'ai',
		async run(uow, input) {
			const memberId = requireMember(uow.actor);
			if (input.ids?.length === 0) return { ok: true as const };
			let q = core(uow.db)
				.updateTable('core_notifications')
				.set({ read_at: uow.clock.now() })
				.where('member_id', '=', memberId)
				.where('read_at', 'is', null);
			if (input.ids) q = q.where('id', 'in', input.ids);
			const result = await q.executeTakeFirst();
			if (Number(result.numUpdatedRows) > 0) uow.emit(notificationRead, { memberId });
			return { ok: true as const };
		},
	});

	const myPreferences = defineAction({
		id: 'core.myNotificationPreferences',
		title: 'How I am notified',
		input: z.object({}),
		output: NotificationPrefsSchema.extend({
			available: z
				.array(z.object({ kind: z.string(), channels: z.array(z.string()) }))
				.describe('The kinds of notification the person may choose for, with their channels'),
		}),
		readOnly: true,
		requires: CORE_CAPABILITIES.notificationsReceive.id,
		ai: {
			thing: 'core.myNotifications',
			label: 'app:agent_read_my_notifications',
			agentsOnly: true,
			description:
				"The person's notification choices (per kind and channel; a kind not listed follows its defaults), their quiet hours, and the kinds they may choose for.",
		},
		async run(uow) {
			const memberId = memberBehind(uow.actor);
			if (memberId === null) return { ...EMPTY_PREFS, available: [] };
			const member = (await uow.family.members()).find((m) => m.id === memberId);
			const held = deps.access().effective(member?.roleId ?? '');
			const channels = deps.channels().map((c) => c.id);
			const available = [...deps.registry().notificationKinds.values()]
				.filter((kind) => !kind.audience || held.has(kind.audience))
				.map((kind) => ({ kind: kind.id, channels }));
			return { ...(await readPrefs(uow.db, memberId)), available };
		},
	});

	const setPreferences = defineAction({
		id: 'core.setNotificationPreferences',
		title: 'Choose how to be notified',
		// Kinds are merged per kind (a kind not sent keeps its choice); quiet hours are replaced.
		input: NotificationPrefsSchema,
		output: NotificationPrefsSchema.extend({ before: NotificationPrefsSchema.optional() }),
		requires: CORE_CAPABILITIES.notificationsReceive.id,
		draftTitle: 'app:draft_title_set_notification_preferences',
		approval: 'ai',
		ai: {
			thing: 'core.myNotifications',
			agentsOnly: true,
			addressToMember: true,
			direct: true,
			description:
				'Choose, per kind of notification and per channel, how the person is told, and their quiet hours. Kinds left out keep their choice; quiet hours are replaced (null: none).',
		},
		undo: ({ before }) =>
			before ? { actionId: 'core.setNotificationPreferences', input: before } : null,
		async run(uow, input) {
			const memberId = requireMember(uow.actor);
			const known = deps.registry().notificationKinds;
			const held = deps.access().effective(roleOf(uow.actor));
			for (const kindId of Object.keys(input.kinds)) {
				const kind = known.get(kindId);
				if (!kind) throw new FamosError('bad_request', `Unknown notification kind "${kindId}"`);
				if (kind.audience && !held.has(kind.audience))
					throw new FamosError(
						'bad_request',
						`Notification kind "${kindId}" is not available to you`,
					);
			}
			const current = await readPrefs(uow.db, memberId);
			const next: NotificationPrefs = {
				kinds: { ...current.kinds, ...input.kinds },
				quietHours: input.quietHours,
			};
			// Each kind sent goes back to what it was; an empty choice follows the kind's defaults.
			const before: NotificationPrefs = {
				kinds: Object.fromEntries(Object.keys(input.kinds).map((k) => [k, current.kinds[k] ?? {}])),
				quietHours: current.quietHours,
			};
			const value = JSON.stringify(next);
			const now = uow.clock.now();
			await core(uow.db)
				.insertInto('core_notification_prefs')
				.values({ member_id: memberId, prefs: value, updated_at: now })
				.onConflict((oc) => oc.column('member_id').doUpdateSet({ prefs: value, updated_at: now }))
				.execute();
			return { ...next, before };
		},
	});

	/* ───────────── Routes ───────────── */

	const NotificationViewSchema = z.object({
		id: z.string(),
		kind: z.string(),
		/** Rendered in the member's language. */
		title: z.string(),
		body: z.string().nullable(),
		/** A path inside the app. */
		url: z.string().nullable(),
		createdAt: z.number(),
		read: z.boolean(),
	});

	const memberLocale = async (ctx: ExtensionContext, memberId: string) => {
		const member = await core(ctx.db)
			.selectFrom('core_members')
			.select('locale')
			.where('id', '=', memberId)
			.executeTakeFirst();
		return member?.locale ?? (await ctx.family.settings()).locale;
	};

	const listNotifications = defineRoute({
		method: 'get',
		path: '/notifications',
		operationId: 'core.listNotifications',
		summary: "The signed-in member's notifications, newest first, with the unread count",
		requires: CORE_CAPABILITIES.notificationsReceive.id,
		query: z.object({ limit: z.coerce.number().int().min(1).max(200).default(50) }),
		response: z.object({ unread: z.number().int(), items: z.array(NotificationViewSchema) }),
		async handle(ctx, { query, actor }) {
			const memberId = requireMember(actor);
			const locale = await memberLocale(ctx, memberId);
			const family = await ctx.family.settings();
			const rows = await core(ctx.db)
				.selectFrom('core_notifications')
				.selectAll()
				.where('member_id', '=', memberId)
				.orderBy('created_at', 'desc')
				.orderBy('id', 'desc')
				.limit(query?.limit ?? 50)
				.execute();
			const unread = await core(ctx.db)
				.selectFrom('core_notifications')
				.select((eb) => eb.fn.countAll<number>().as('n'))
				.where('member_id', '=', memberId)
				.where('read_at', 'is', null)
				.executeTakeFirstOrThrow();
			return {
				unread: Number(unread.n),
				items: rows.map((r) => ({
					id: r.id,
					kind: r.kind,
					title: deps.translate(locale, r.title_key, readParams(r.title_params, locale, family)),
					body: r.body_key
						? deps.translate(locale, r.body_key, readParams(r.body_params, locale, family))
						: null,
					url: r.url,
					createdAt: r.created_at,
					read: r.read_at !== null,
				})),
			};
		},
	});

	const getPreferences = defineRoute({
		method: 'get',
		path: '/notifications/preferences',
		operationId: 'core.getNotificationPreferences',
		summary: 'Notification kinds and channels, and how the signed-in member set them',
		requires: CORE_CAPABILITIES.notificationsReceive.id,
		response: z.object({
			kinds: z.array(
				z.object({
					id: z.string(),
					/** Translated. */
					label: z.string(),
					/** Channel ids on by default. */
					defaultChannels: z.array(z.string()),
					/** Only for those who switch it on: every channel starts off. */
					optIn: z.boolean(),
					/** The part of the preferences screen it is listed in. */
					group: NotificationGroupSchema,
					/** Translated: one line saying what it is. */
					description: z.string().optional(),
					/** Where what it tells about is set up: an in-app path and translated words. */
					link: z.object({ path: z.string(), label: z.string() }).optional(),
				}),
			),
			channels: z.array(
				z.object({
					id: z.string(),
					label: z.string(),
					available: z.boolean(),
					/** What to do when the member cannot be reached through it, if the channel says. */
					hint: z.string().optional(),
				}),
			),
			prefs: NotificationPrefsSchema,
		}),
		async handle(ctx, { actor }) {
			const memberId = requireMember(actor);
			const locale = await memberLocale(ctx, memberId);
			const features = deps.features();
			const held = deps.access().effective(roleOf(actor));
			const channels = deps.channels();
			const reach = await Promise.all(
				channels.map(async (c) => ({ c, available: await reachable(c, memberId, ctx.logger) })),
			);
			const prefs = await readPrefs(ctx.db, memberId);
			const anyReachable = reach.some((r) => r.available);
			return {
				kinds: [...deps.registry().notificationKinds.values()]
					.filter((k) => features.isOn(ownerOf(k.id)))
					.filter((k) => !k.audience || held.has(k.audience))
					// Without a channel to switch it on, a kind only for those who ask is not theirs.
					.filter((k) => !k.optIn || anyReachable)
					.map((k) => ({
						id: k.id,
						label: deps.translate(locale, k.label),
						defaultChannels: k.optIn
							? []
							: k.defaultChannels
								? [...k.defaultChannels]
								: channels.filter((c) => c.onByDefault).map((c) => c.id),
						optIn: k.optIn === true,
						group: k.group ?? 'everyday',
						...(k.description && { description: deps.translate(locale, k.description) }),
						...(k.link && {
							link: { path: k.link.path, label: deps.translate(locale, k.link.label) },
						}),
					})),
				channels: reach.map(({ c, available }) => ({
					id: c.id,
					label: deps.translate(locale, c.label),
					available,
					...(!available && c.hint && { hint: deps.translate(locale, c.hint) }),
				})),
				prefs,
			};
		},
	});

	return {
		notifier,
		jobs: [notify, deliver],
		actions: [markRead, setPreferences, myPreferences],
		routes: [listNotifications, getPreferences],
	};
}
