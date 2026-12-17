import { defineExtension } from '@famos/sdk';
import pkg from '../../package.json' with { type: 'json' };
import de from '../messages/de.json' with { type: 'json' };
import en from '../messages/en.json' with { type: 'json' };
import es from '../messages/es.json' with { type: 'json' };
import nl from '../messages/nl.json' with { type: 'json' };
import tr from '../messages/tr.json' with { type: 'json' };
import { aiContext, aiContextTasks } from './context.ts';
import { shoppingDigest, tasksDigest } from './digest.ts';
import { remindJob, taskDueKind } from './reminders.ts';
import {
	addShoppingItems,
	archiveShoppingList,
	checkShoppingItem,
	clearBought,
	createShoppingList,
	deleteShoppingItem,
	listShoppingItems,
	listShoppingLists,
	removeShoppingItems,
	renameShoppingList,
	restoreShoppingItem,
	restoreShoppingItems,
	shoppingChanged,
	shoppingEdit,
	shoppingList,
	shoppingManage,
	undoAddShoppingItems,
	updateShoppingItem,
} from './shopping.ts';
import { migrations } from './store.ts';
import {
	addTask,
	changeTask,
	completeTask,
	deleteTask,
	getTask,
	listsView,
	listTasks,
	openTasks,
	reopenTask,
	restoreTask,
	taskChanged,
	tasksComplete,
	tasksEdit,
	updateTask,
} from './tasks.ts';
import { listKinds } from './understand.ts';

/** Lists extension: family tasks (with repeating chores) and shopping lists. */
export default defineExtension({
	manifest: pkg.famos,
	messages: { en, tr, de, es, nl },
	migrations,
	ai: {
		context: [aiContext.id, aiContextTasks.id],
		kinds: listKinds,
		grants: [
			{ id: 'lists.tasks', label: 'lists:agent_thing_tasks', what: 'lists:agent_thing_tasks_what' },
			{
				id: 'lists.shopping',
				label: 'lists:agent_thing_shopping',
				what: 'lists:agent_thing_shopping_what',
			},
			{
				id: 'lists.remove',
				label: 'lists:agent_thing_remove',
				what: 'lists:agent_thing_remove_what',
				risk: 'high',
				removes: true,
			},
		],
	},
	actions: [
		openTasks,
		shoppingList,
		tasksDigest,
		shoppingDigest,
		aiContext,
		aiContextTasks,
		addTask,
		updateTask,
		changeTask,
		completeTask,
		reopenTask,
		deleteTask,
		restoreTask,
		addShoppingItems,
		updateShoppingItem,
		checkShoppingItem,
		deleteShoppingItem,
		restoreShoppingItem,
		restoreShoppingItems,
		removeShoppingItems,
		undoAddShoppingItems,
		clearBought,
		createShoppingList,
		renameShoppingList,
		archiveShoppingList,
	],
	routes: [listTasks, getTask, listShoppingLists, listShoppingItems],
	events: [taskChanged, shoppingChanged],
	capabilities: [listsView, tasksEdit, tasksComplete, shoppingEdit, shoppingManage],
	notifications: [taskDueKind],
	jobs: [remindJob],
});
