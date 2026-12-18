import { defineAction } from '@famos/sdk';
import { z } from 'zod';
import { FeedSchema, SubscriptionSchema } from '../contract/index.ts';
import { calendarManage } from './capabilities.ts';
import { toFeed } from './feeds.ts';
import { events } from './store.ts';
import { toSubscription } from './subscriptions.ts';

/**
 * The subscriptions and secret addresses, for an outside agent whose key opens them: what it needs
 * to change, refresh or stop one. Never an address, only its host.
 */
export const calendarLinks = defineAction({
	id: 'calendar.links',
	title: 'Calendar subscriptions and secret addresses',
	input: z.object({}),
	output: z.object({ subscriptions: z.array(SubscriptionSchema), feeds: z.array(FeedSchema) }),
	readOnly: true,
	requires: calendarManage.id,
	ai: {
		thing: 'calendar.subscriptions',
		label: 'calendar:agent_read_links',
		agentsOnly: true,
		description:
			'Lists the calendars the family subscribes to (by name and host) and the secret calendar addresses made for other apps (by label). Use it to find one before changing, refreshing or stopping it.',
	},
	async run(uow) {
		const db = events(uow.db);
		const [subscriptions, feeds] = await Promise.all([
			db.selectFrom('calendar_subscriptions').selectAll().orderBy('created_at').execute(),
			db
				.selectFrom('calendar_feeds')
				.selectAll()
				.where('revoked_at', 'is', null)
				.orderBy('created_at', 'desc')
				.execute(),
		]);
		return { subscriptions: subscriptions.map(toSubscription), feeds: feeds.map(toFeed) };
	},
});
