import type { AnyActionDefinition } from './actions.ts';
import { assertRestrictiveDefaults, type CapabilityDefinition } from './capabilities.ts';
import type { ExtensionContext } from './context.ts';
import type { ConversationProvider } from './conversation.ts';
import type { EventDefinition } from './events.ts';
import type { AnyJobDefinition, JobContext } from './jobs.ts';
import { type ExtensionManifest, type ExtensionManifestInput, parseManifest } from './manifest.ts';
import type { MentionKindDefinition } from './mention-kinds.ts';
import type { ExtensionMessages } from './messages.ts';
import type { NotificationChannelDefinition } from './notification-channels.ts';
import type { NotificationKindDefinition } from './notifications.ts';
import type { DbExecutor } from './ports.ts';
import type { AnyRouteDefinition } from './routes.ts';
import type { ShareTarget } from './share.ts';

/** A forward-only schema migration. There is no `down`. */
export interface Migration {
	up(db: DbExecutor): Promise<void>;
}

/**
 * Migrations keyed by name. Names sort lexicographically into execution order, so use a
 * zero-padded prefix: `0001_create_items`. Released migrations are never edited.
 */
export type Migrations = Readonly<Record<string, Migration>>;

/** What an extension's `onRestore` gets: its own context, and the database that was set aside. */
export interface RestoreContext extends JobContext {
	/** This extension's own tables in the database before the restore, read-only; null if none. */
	readonly previous: DbExecutor | null;
}

export interface ExtensionDefinition {
	/** What the extension is and what it reaches, from the `famos` field of its package.json. */
	readonly manifest: ExtensionManifest;
	/** The manifest's id: the namespace of everything it declares and the API path segment. */
	readonly id: string;
	readonly migrations: Migrations;
	readonly actions: readonly AnyActionDefinition[];
	readonly routes: readonly AnyRouteDefinition[];
	readonly jobs: readonly AnyJobDefinition[];
	readonly events: readonly EventDefinition[];
	/** What this extension protects. */
	readonly capabilities: readonly CapabilityDefinition[];
	/** What this extension may tell people; `notify` refuses undeclared kinds. */
	readonly notifications: readonly NotificationKindDefinition[];
	/** Ways it reaches people outside the app; the id is its own or `<id>.<name>`. */
	readonly channels: readonly NotificationChannelDefinition[];
	/**
	 * Holds data the AI should not reach unless the family allows it (health). Its AI
	 * access starts Off instead of Any provider. Only marks; the family decides.
	 */
	readonly sensitive: boolean;
	/**
	 * The typed-id prefixes of the records this extension owns and hands to a service such as
	 * records (`vehicle` for `vehicle_<uuid>`). Only the owner's actions are trusted to speak for
	 * such a record when they run a service action that is `nested.governedBy: 'owner'`.
	 */
	readonly recordIds?: readonly string[];
	/**
	 * What the extension tells the AI about its records.
	 * `context` is the id of a read-only action of this extension that returns an
	 * `AiContext`; the Inbox calls it as the AI actor, so a locked area contributes nothing.
	 */
	readonly ai?: AiExtensionHints;
	/** Receives what members share from outside the app; listed in the manifest's `provides`. */
	readonly shareTarget?: ShareTarget;
	/** Answers members who ask from outside the app; listed in the manifest's `provides`. */
	readonly conversation?: ConversationProvider;
	/**
	 * Its texts by language, imported from `src/messages/<code>.json`: `en` and the translations
	 * it ships. The host registers them under the extension's id.
	 */
	readonly messages?: ExtensionMessages;
	/** Optional wiring after all extensions are loaded, e.g. event subscriptions. */
	register?(ctx: ExtensionContext): void | Promise<void>;
	/**
	 * Ends what a member made for use away from a session (an address, a key) when their sign-ins
	 * end: they signed out everywhere, set a new password or were archived. Core enqueues it in the
	 * same transaction as that change and the queue retries it until it succeeds, so it must be
	 * idempotent. It runs even when the extension is turned off.
	 */
	endCredentials?(ctx: JobContext, memberId: string): Promise<void>;
	/**
	 * Runs once on the first start after a backup was restored, so a decision made after the
	 * backup (an address stopped, a link removed) is not undone by it. `previous` reads this
	 * extension's own tables, read-only, in the database the restore moved aside; it is null when
	 * there was none (a new server). Carry over only what ends or removes access, never what
	 * grants it. Returns how many such decisions it carried, for the note admins get. It may run
	 * more than once, so it must be idempotent.
	 */
	onRestore?(ctx: RestoreContext): Promise<number>;
}

export interface AiExtensionHints {
	/** One context action, or several when the area has more than one kind of record. */
	context?: string | readonly string[];
	/** What family search may index of this extension. */
	index?: AiIndex;
	/**
	 * What the model may read for this extension from shared messages, and how it is turned into
	 * suggestions (`defineMentionKind`). Ids are `<extension id>.<kind>`.
	 */
	kinds?: readonly MentionKindDefinition[];
	/**
	 * The things an agent's key grants one by one (events, tasks, the lights), each to its own
	 * level. Actions name theirs with `ai.thing`, or per input with `ai.grant`. Ids are
	 * `<extension id>.<thing>`; `label` and `what` are catalog keys; `risk: 'high'` marks what
	 * cannot be undone or reaches far: a key opens it only by name, only to suggest, and the
	 * person confirms it. `group` sorts core's things into the areas a person sees.
	 */
	grants?: readonly AgentGrantPart[];
}

/** See `AiExtensionHints.grants`. */
export interface AgentGrantPart {
	id: string;
	label: string;
	what?: string;
	risk?: 'high';
	group?: string;
	/** The area's deleting and removing, which a person opens with one switch. */
	removes?: boolean;
	/**
	 * For a part named per input: the actions (`ai.grant`) that may fall under it, for the list of
	 * what a key opens.
	 */
	actions?: readonly string[];
}

/** One entity as search reads it: plain text, which core cuts into chunks and embeds. */
export interface AiIndexDocument {
	/** Shown as the result's title; also part of every chunk's text. */
	title: string;
	/** Plain text. Leave out anything the AI should not read (account numbers, serial numbers). */
	text: string;
	/** A path inside the app that opens the entity, for the result's link. */
	href: string;
	/**
	 * Set when this entity needs a capability other than the kind's (an obligation names the
	 * capability of its area as its audience). It must be one the person holds as well, and its
	 * area must be open to the AI, for the AI to find the entity.
	 */
	capability?: string;
	/**
	 * Set when only one member sees the entity (the Inbox item of whoever shared it). Others
	 * see it only if they hold the kind's `viewAll` capability.
	 */
	ownerMemberId?: string | null;
}

export interface AiIndexKind {
	/**
	 * Who may find this kind through search: a member (or the AI acting for them) needs this
	 * capability, whatever the model. Use the capability that lets people see these entities.
	 */
	capability: string;
	/** Members holding this capability also see entities that have an `ownerMemberId`. */
	viewAll?: string;
	/**
	 * Reads one entity from the extension's own tables. Null when it is gone or must not be
	 * indexed (archived, filed, dismissed). Runs in a job, never in a transaction.
	 */
	load(ctx: ExtensionContext, id: string): Promise<AiIndexDocument | null>;
}

export interface AiIndex {
	/**
	 * The kinds of entity, keyed `<extension id>.<kind>` (for example `kitchen.recipe`). Ask
	 * for a (re)index with `uow.ai.reindex(kind, id)` / `ctx.ai.reindex(kind, id)` after every
	 * change and `remove` when the entity is deleted.
	 */
	kinds: Readonly<Record<string, AiIndexKind>>;
	/**
	 * Walks every entity in pages, for rebuilding the index (a model change, an area turned on
	 * again). `cursor` is null for the first page; return `next: null` at the end.
	 */
	list(
		ctx: ExtensionContext,
		cursor: string | null,
	): Promise<{ items: { kind: string; id: string }[]; next: string | null }>;
}

export function defineExtension(definition: {
	/** The `famos` field of the extension's package.json. */
	manifest: ExtensionManifestInput;
	migrations?: Migrations;
	actions?: readonly AnyActionDefinition[];
	routes?: readonly AnyRouteDefinition[];
	jobs?: readonly AnyJobDefinition[];
	events?: readonly EventDefinition[];
	capabilities?: readonly CapabilityDefinition[];
	notifications?: readonly NotificationKindDefinition[];
	channels?: readonly NotificationChannelDefinition[];
	sensitive?: boolean;
	recordIds?: readonly string[];
	ai?: AiExtensionHints;
	shareTarget?: ShareTarget;
	conversation?: ConversationProvider;
	messages?: ExtensionMessages;
	register?(ctx: ExtensionContext): void | Promise<void>;
	endCredentials?(ctx: JobContext, memberId: string): Promise<void>;
	onRestore?(ctx: RestoreContext): Promise<number>;
}): ExtensionDefinition {
	const manifest = parseManifest(definition.manifest);
	const { id } = manifest;

	const ext: ExtensionDefinition = {
		migrations: {},
		actions: [],
		routes: [],
		jobs: [],
		events: [],
		capabilities: [],
		notifications: [],
		channels: [],
		sensitive: false,
		...definition,
		manifest,
		id,
	};

	const owned = (kind: string, name: string) => {
		if (!name.startsWith(`${id}.`))
			throw new Error(`${kind} "${name}" must be namespaced as "${id}.…"`);
	};
	for (const action of ext.actions) owned('Action', action.id);
	for (const route of ext.routes) owned('Route operationId', route.operationId);
	for (const job of ext.jobs) owned('Job', job.name);
	for (const event of ext.events) owned('Event', event.name);
	for (const kind of ext.notifications) owned('Notification kind', kind.id);
	for (const channel of ext.channels) {
		if (channel.id !== id && !channel.id.startsWith(`${id}.`))
			throw new Error(`Notification channel "${channel.id}" must be "${id}" or "${id}.…"`);
	}
	for (const capability of ext.capabilities) {
		owned('Capability', capability.id);
		assertRestrictiveDefaults(id, capability);
	}
	for (const id of [ext.ai?.context ?? []].flat()) owned('AI context action', id);
	if (ext.shareTarget) owned('Share target capability', ext.shareTarget.requires);
	if (ext.conversation) owned('Conversation capability', ext.conversation.requires);
	for (const kind of Object.keys(ext.ai?.index?.kinds ?? {})) owned('AI index kind', kind);
	for (const kind of ext.ai?.kinds ?? []) owned('Mention kind', kind.id);
	for (const part of ext.ai?.grants ?? []) owned('Agent grant', part.id);
	return ext;
}
