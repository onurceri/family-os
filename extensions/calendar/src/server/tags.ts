import {
	AiContextSchema,
	defineAction,
	defineRoute,
	FamosError,
	type UnitOfWork,
} from '@famos/sdk';
import { z } from 'zod';
import {
	DeleteTagInputSchema,
	normalizeTags,
	TagSchema,
	tagKey,
	UpdateTagInputSchema,
} from '../contract/index.ts';
import { calendarEdit, calendarView, eventChanged, tagChanged } from './capabilities.ts';
import { events, tagsOf } from './store.ts';

/**
 * Tags are free text on events. The family's tag list (names and colours) follows what events use
 * (`ensureTags`); here are the actions to tidy it: rename or recolour a tag, merge two, delete one.
 * A rename or delete rewrites the events in the same transaction. `updated_at` stays as it is: it
 * guards planned reminders, and tags do not change when a reminder fires.
 */

/**
 * Rewrites the tag lists of all events that have `key`; `replace` null removes the tag. Each event
 * it changed is announced, so a reader of the change log learns that those events changed.
 */
async function rewriteEvents(uow: UnitOfWork, key: string, replace: string | null) {
	const t = events(uow.db);
	const rows = await t
		.selectFrom('calendar_events')
		.select(['id', 'tags'])
		.where('tags', 'is not', null)
		.execute();
	for (const row of rows) {
		const current = tagsOf(row.tags);
		if (!current.some((name) => tagKey(name) === key)) continue;
		const next = normalizeTags(
			current.flatMap((name) => (tagKey(name) === key ? (replace ? [replace] : []) : [name])),
		);
		await t
			.updateTable('calendar_events')
			.set({ tags: next.length ? JSON.stringify(next) : null })
			.where('id', '=', row.id)
			.execute();
		uow.emit(eventChanged, { eventId: row.id });
	}
}

async function loadTag(db: UnitOfWork['db'], name: string) {
	const row = await events(db)
		.selectFrom('calendar_tags')
		.selectAll()
		.where('key', '=', tagKey(name))
		.executeTakeFirst();
	if (!row) throw new FamosError('not_found', 'Tag not found');
	return row;
}

export const updateTag = defineAction({
	id: 'calendar.updateTag',
	draftTitle: 'calendar:draft_title_update_tag',
	ai: {
		agentsOnly: true,
		thing: 'calendar.tags',
		description: 'Rename or recolour a calendar tag',
	},
	title: 'Rename or recolour a calendar tag',
	input: UpdateTagInputSchema,
	output: TagSchema,
	requires: calendarEdit.id,
	approval: 'ai',
	async run(uow, input) {
		const current = await loadTag(uow.db, input.name);
		const t = events(uow.db);
		let name = current.name;
		let color = current.color;
		if (input.color !== undefined) color = input.color;
		if (input.newName !== undefined) {
			const newName = normalizeTags([input.newName])[0];
			if (!newName) throw new FamosError('bad_request', 'The name is empty');
			const newKey = tagKey(newName);
			if (newKey !== current.key) {
				// Renaming onto a tag that exists merges into it: its spelling stays.
				const target = await t
					.selectFrom('calendar_tags')
					.selectAll()
					.where('key', '=', newKey)
					.executeTakeFirst();
				await rewriteEvents(uow, current.key, target?.name ?? newName);
				await t.deleteFrom('calendar_tags').where('key', '=', current.key).execute();
				if (target) {
					color = input.color ?? target.color;
					await t.updateTable('calendar_tags').set({ color }).where('key', '=', newKey).execute();
					name = target.name;
				} else {
					await t
						.insertInto('calendar_tags')
						.values({ key: newKey, name: newName, color, created_at: current.created_at })
						.execute();
					name = newName;
				}
				uow.emit(tagChanged, {});
				return { name, color };
			}
			// Only the spelling changes (case): events follow.
			name = newName;
			await rewriteEvents(uow, current.key, newName);
		}
		await t
			.updateTable('calendar_tags')
			.set({ name, color })
			.where('key', '=', current.key)
			.execute();
		uow.emit(tagChanged, {});
		return { name, color };
	},
});

export const deleteTag = defineAction({
	id: 'calendar.deleteTag',
	draftTitle: 'calendar:draft_title_delete_tag',
	ai: {
		agentsOnly: true,
		thing: 'calendar.remove',
		description: 'Delete a calendar tag from the list and from every event',
	},
	title: 'Delete a calendar tag from the list and from every event',
	input: DeleteTagInputSchema,
	output: z.object({ ok: z.literal(true) }),
	requires: calendarEdit.id,
	approval: 'ai',
	async run(uow, { name }) {
		const current = await loadTag(uow.db, name);
		await rewriteEvents(uow, current.key, null);
		await events(uow.db).deleteFrom('calendar_tags').where('key', '=', current.key).execute();
		uow.emit(tagChanged, {});
		return { ok: true as const };
	},
});

export const listTags = defineRoute({
	method: 'get',
	path: '/tags',
	operationId: 'calendar.listTags',
	summary: 'The family tags with their colours',
	requires: calendarView.id,
	response: z.array(TagSchema),
	async handle(ctx) {
		return events(ctx.db)
			.selectFrom('calendar_tags')
			.select(['name', 'color'])
			.orderBy('key')
			.execute();
	},
});

const MAX_CONTEXT_TAGS = 50;

/**
 * The family's calendar tags, for the AI: an event it proposes should reuse a tag the family
 * already has instead of inventing a near duplicate. Read by the Inbox as the AI actor.
 */
export const aiContext = defineAction({
	id: 'calendar.aiContext',
	title: 'Calendar tags, for the AI',
	input: z.object({}),
	output: AiContextSchema,
	readOnly: true,
	requires: calendarView.id,
	ai: {
		thing: 'calendar.events',
		label: 'calendar:agent_read_tags',
		description: 'Lists the tags the family already uses on calendar events.',
	},
	async run(uow) {
		const rows = await events(uow.db)
			.selectFrom('calendar_tags')
			.select('name')
			.orderBy('key')
			.limit(MAX_CONTEXT_TAGS)
			.execute();
		return {
			kind: 'calendar_tag',
			label: 'Existing calendar tags',
			plain: true as const,
			items: rows.map((r) => ({ id: r.name, label: r.name })),
		};
	},
});
