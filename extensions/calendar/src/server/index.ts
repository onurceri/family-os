import { defineExtension } from '@famos/sdk';
import pkg from '../../package.json' with { type: 'json' };
import de from '../messages/de.json' with { type: 'json' };
import en from '../messages/en.json' with { type: 'json' };
import es from '../messages/es.json' with { type: 'json' };
import nl from '../messages/nl.json' with { type: 'json' };
import tr from '../messages/tr.json' with { type: 'json' };
import { calendarLinks } from './agent-reads.ts';
import {
	calendarEdit,
	calendarManage,
	calendarView,
	eventChanged,
	subscriptionChanged,
	tagChanged,
} from './capabilities.ts';
import { changeEvent, putOccurrenceBack } from './change-event.ts';
import { aiContextEvents } from './context.ts';
import { calendarDigest } from './digest.ts';
import { createEvent, deleteEvent, restoreEvent, updateEvent } from './event-actions.ts';
import { getEvent, getStatus, listCountdowns, listOccurrences } from './event-routes.ts';
import {
	carryStoppedFeeds,
	createFeed,
	endFeedsOf,
	feedRoute,
	listFeeds,
	revokeFeed,
	touchFeed,
} from './feeds.ts';
import { findEvents } from './find-events.ts';
import { reminderKind, remindJob } from './reminders.ts';
import { searchIndex } from './search.ts';
import { migrations } from './store.ts';
import {
	addSubscription,
	listSubscriptions,
	refreshAllSubscriptions,
	refreshJob,
	refreshSubscription,
	removeSubscription,
	updateSubscription,
} from './subscriptions.ts';
import { aiContext, deleteTag, listTags, updateTag } from './tags.ts';
import { calendarKinds } from './understand.ts';

export { changeEvent, putOccurrenceBack } from './change-event.ts';
export { createEvent, deleteEvent, restoreEvent, updateEvent } from './event-actions.ts';
export { findEvents } from './find-events.ts';
/**
 * Calendar extension: family events with members, all-day days and recurrence; secret ICS feeds
 * out and read-only subscriptions in.
 */
export {
	calendarEdit,
	calendarManage,
	calendarView,
	eventChanged,
	subscriptionChanged,
	tagChanged,
};

export default defineExtension({
	manifest: pkg.famos,
	messages: { en, tr, de, es, nl },
	migrations,
	ai: {
		index: searchIndex,
		context: [aiContext.id, aiContextEvents.id],
		kinds: calendarKinds,
		grants: [
			{
				id: 'calendar.events',
				label: 'calendar:agent_thing_events',
				what: 'calendar:agent_thing_events_what',
			},
			{
				id: 'calendar.tags',
				label: 'calendar:agent_thing_tags',
				what: 'calendar:agent_thing_tags_what',
			},
			{
				id: 'calendar.subscriptions',
				label: 'calendar:agent_thing_subscriptions',
				what: 'calendar:agent_thing_subscriptions_what',
				risk: 'high',
			},
			{
				id: 'calendar.remove',
				label: 'calendar:agent_thing_remove',
				what: 'calendar:agent_thing_remove_what',
				risk: 'high',
				removes: true,
			},
		],
	},
	actions: [
		findEvents,
		calendarDigest,
		createEvent,
		updateEvent,
		changeEvent,
		deleteEvent,
		restoreEvent,
		putOccurrenceBack,
		updateTag,
		deleteTag,
		aiContext,
		aiContextEvents,
		revokeFeed,
		calendarLinks,
		touchFeed,
		addSubscription,
		updateSubscription,
		removeSubscription,
		refreshSubscription,
		refreshAllSubscriptions,
	],
	routes: [
		listOccurrences,
		listCountdowns,
		getStatus,
		getEvent,
		listTags,
		listFeeds,
		createFeed,
		feedRoute,
		listSubscriptions,
	],
	events: [eventChanged, subscriptionChanged, tagChanged],
	capabilities: [calendarView, calendarEdit, calendarManage],
	notifications: [reminderKind],
	jobs: [remindJob, refreshJob],
	endCredentials: endFeedsOf,
	onRestore: carryStoppedFeeds,
});
