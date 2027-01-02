<script lang="ts">
	import { isApiError } from '@famos/api-client';
	import { Button } from '@famos/ui/button';
	import {
		AwaitingMark,
		Chip,
		Composer,
		ConfirmButton,
		Dialog,
		editLabel,
		removeLabels,
		EmptyArt,
		FIELD_REASON,
		FieldError,
		fieldErrorId,
		focusFirstInvalid,
		IconButton,
		lengthState,
		LimitCounter,
		Menu,
		type MenuItem,
		Page,
		SidePanel,
		ViewOnly,
		SelectField,
		wide,
	} from '@famos/ui/famos';
	import { Input } from '@famos/ui/input';
	import { Label } from '@famos/ui/label';
	import { Check, ChevronRight, MoreHorizontal, Pencil, Plus, Trash2 } from '@lucide/svelte';
	import { tick, untrack } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { slide } from 'svelte/transition';
	import {
		CATEGORIES,
		LIST_NAME_MAX,
		SHOPPING_QUANTITY_MAX,
		SHOPPING_TITLE_MAX,
		type Category,
		type ShoppingItem,
		type ShoppingList,
	} from '../contract/index.js';
	import {
		addItems,
		archiveList,
		checkItem,
		clearBought,
		createList,
		deleteItem,
		loadItems,
		loadLists,
		type Outcome,
		renameList,
		restoreItem,
		updateItem,
	} from './data.js';
	import type { AlreadyOnList } from './already-on-list.js';
	import { movedToHiddenCart } from './format.js';
	import { useLists } from './i18n.js';
	import LoadFailed from './LoadFailed.svelte';
	import ListsHeader from './ListsHeader.svelte';
	import { latestOnly } from '@famos/ui/latest-only';
	import { listChanged } from './shown-list.js';
	import {
		addBatch,
		failed,
		noPendingAdds,
		type PendingAdds,
		pendingItems,
		readApplied,
		readBegun,
		saved,
	} from './pending-adds.js';
	import { longestTitle, parseQuickAdd } from './quick-add.js';
	import { revealRow } from './reveal.js';

	/**
	 * The Shopping page, made for the shop: one hand, a phone. The lists as chips, a big add field
	 * (at the bottom above the tabs on a phone, within the thumb's reach; on top elsewhere), big
	 * rows to tick, and what is ticked slides into "In the cart" at the bottom (a column of its own
	 * on a wide page), with "Clear the cart".
	 */
	const { app, t } = useLists();

	// What the viewer may do. A control they may not use is not drawn; adding and ticking are the
	// page's own job, so without them the page says it is view only.
	const mayAdd = $derived(app.access('lists.addShoppingItems') !== 'no');
	const mayTick = $derived(app.access('lists.checkShoppingItem') !== 'no');
	const mayEdit = $derived(app.access('lists.updateShoppingItem') !== 'no');
	const mayClear = $derived(app.access('lists.clearBought') !== 'no');
	const mayCreateList = $derived(app.access('lists.createShoppingList') !== 'no');
	const mayRenameList = $derived(app.access('lists.renameShoppingList') !== 'no');
	const mayArchiveList = $derived(app.access('lists.archiveShoppingList') !== 'no');
	/** The item whose menu is open: whether it may be removed can turn on who added it. */
	let menuFor = $state<string | null>(null);
	const mayDelete = (id: string, exact: boolean) =>
		(exact
			? app.accessFor('lists.deleteShoppingItem', { id })
			: app.access('lists.deleteShoppingItem')) !== 'no';

	/** The words of a removal: "Suggest removing" when it would wait for approval. */
	const removal = (actionId: string, label: string, confirmLabel: string, input?: unknown) =>
		removeLabels(app, actionId, { label, confirmLabel }, input);

	let lists = $state<ShoppingList[]>([]);
	let selectedId = $state<string | null>(null);
	const list = $derived(lists.find((l) => l.id === selectedId) ?? lists[0] ?? null);
	let items = $state<ShoppingItem[]>([]);
	let loadError = $state(false);
	/** The items of the chosen list have been read once (an empty list is then really empty). */
	let itemsLoaded = $state(false);
	/** Optimistic check state by item id. */
	let pending = $state<Record<string, boolean>>({});

	// Changes kept on this device while offline: shown as if saved, marked "waiting".
	const queuedChecks = $derived(
		new Map(
			app
				.waiting()
				.filter((w) => w.actionId === 'lists.checkShoppingItem')
				.map((w) => {
					const input = w.input as { id: string; done: boolean };
					return [input.id, input.done] as const;
				}),
		),
	);
	const queuedAdds = $derived(
		app
			.waiting()
			.filter((w) => w.actionId === 'lists.addShoppingItems')
			.flatMap((w, n) => {
				const input = w.input as { listId?: string; items: { title: string; quantity?: string }[] };
				if (input.listId && input.listId !== list?.id) return [];
				return input.items.map((item, i) => ({ ...item, id: `queued-${n}-${i}` }));
			}),
	);

	// Items someone asked to add that wait for approval: shown as such until they are decided.
	const approvalAdds = $derived(
		list
			? app.awaitedNew(['lists.addShoppingItems'], list.id).flatMap((change, n) => {
					const input = change.input as { items?: { title?: unknown; quantity?: unknown }[] };
					const by = app.members().find((m) => m.id === change.by)?.displayName;
					const mark = by
						? app.t('app:draft_waiting_by', { name: by })
						: app.t('app:draft_waiting');
					return (input.items ?? []).flatMap((item, i) =>
						typeof item.title === 'string'
							? [
									{
										id: `${change.draftId ?? n}-${i}`,
										title: item.title,
										quantity: typeof item.quantity === 'string' ? item.quantity : undefined,
										mark,
									},
								]
							: [],
					);
				})
			: [],
	);
	// Items just added, shown at once while the server answers (a slow connection takes seconds),
	// so the list never looks as if Enter did nothing. They stay until a read of the list that
	// holds them replaces them, or go when the add fails (the text comes back with a message).
	let adding = $state.raw<PendingAdds>(noPendingAdds);
	const sendingHere = $derived(pendingItems(adding, list?.id));
	const waitingAdds = $derived([
		...sendingHere.map((item) => ({ ...item, mark: t('adding') })),
		...queuedAdds.map((item) => ({ ...item, mark: t('waiting_to_send') })),
		...approvalAdds,
	]);

	async function refreshLists() {
		try {
			lists = await loadLists();
			loadError = false;
		} catch {
			loadError = true;
		}
	}
	async function retryLoad() {
		await refreshLists();
		if (list) await refreshItems(list.id);
	}
	const itemReads = latestOnly();
	async function refreshItems(listId: string) {
		const stillCurrent = itemReads.begin();
		// Untracked: effects call this, and reading what it writes would make them rerun forever.
		const begun = untrack(() => readBegun(adding));
		adding = begun.state;
		// An answer that was overtaken, or is for a list no longer shown, must not replace the items.
		const usable = () => stillCurrent() && list?.id === listId;
		try {
			const loaded = await loadItems(listId);
			if (usable()) {
				items = loaded;
				adding = readApplied(adding, begun.read);
			}
		} catch {
			if (usable()) loadError = true;
		} finally {
			if (usable()) itemsLoaded = true;
		}
	}

	$effect(() => {
		void app.offline(); // load again when the connection is back
		void refreshLists();
		return app.onEvent('lists.shopping.', () => void refreshLists());
	});
	let rowsOf: string | undefined;
	$effect(() => {
		const id = list?.id;
		// Untracked: only a change of the shown list drops the rows, never a re-read of the same one.
		untrack(() => {
			if (!listChanged(rowsOf, id)) return;
			rowsOf = id;
			items = [];
			itemsLoaded = false;
			pending = {};
		});
		if (!id) return;
		void app.offline();
		void refreshItems(id);
		return app.onEvent('lists.shopping.', (_name, payload) => {
			if ((payload as { listId?: string } | null)?.listId === id) void refreshItems(id);
		});
	});

	// When waiting changes were sent (the queue got shorter), read the list again.
	let waitingBefore = 0;
	$effect(() => {
		const n = app.waiting().length;
		if (n < waitingBefore && list) void refreshItems(list.id);
		waitingBefore = n;
	});

	const isDone = (item: ShoppingItem) =>
		pending[item.id] ?? queuedChecks.get(item.id) ?? item.doneAt !== null;
	const isWaiting = (item: ShoppingItem) => queuedChecks.has(item.id);
	const open = $derived(items.filter((i) => i.doneAt === null));
	const bought = $derived(items.filter((i) => i.doneAt !== null));
	const sections = $derived(
		CATEGORIES.map((category) => ({
			category,
			items: open.filter((i) => i.category === category),
		})).filter((s) => s.items.length),
	);
	const catLabel = (c: Category) => t(`cat_${c}`);
	const toGet = $derived(open.length + sendingHere.length + queuedAdds.length);

	// A ticked item slides out of the list and into the cart (150 ms; none with reduced motion).
	// Only the item that was just ticked moves: a list that loads or changes does not animate.
	const moving = new Set<string>();
	function move(node: Element, { id }: { id: string }) {
		return moving.has(id) && !prefersReducedMotion.current
			? slide(node, { duration: 150 })
			: { duration: 0 };
	}

	// On a phone the add field sits above the tab bar: the toast rises above it, and what is
	// scrolled into view stops above it too.
	$effect(() => {
		const root = document.documentElement;
		root.style.setProperty('--fab-clearance', 'calc(var(--fab-bottom, 0px) - 12px)');
		root.style.setProperty(
			'scroll-padding-bottom',
			'calc(var(--fab-bottom, 0px) + 6rem + env(safe-area-inset-bottom))',
		);
		return () => {
			root.style.removeProperty('--fab-clearance');
			root.style.removeProperty('scroll-padding-bottom');
		};
	});

	function report(outcome: Outcome, message?: string) {
		if (outcome === 'queued') app.toast(t('queued_toast'));
		else if (outcome === 'drafted') app.sentForApproval();
		else if (message) app.toast(message);
	}

	async function toggle(item: ShoppingItem, to?: boolean) {
		const next = to ?? !isDone(item);
		moving.add(item.id);
		setTimeout(() => moving.delete(item.id), 1000);
		pending[item.id] = next;
		try {
			const outcome = await checkItem(
				app,
				item.id,
				next,
				t(next ? 'label_check' : 'label_uncheck', { title: item.title }),
			);
			report(outcome);
			// With the cart folded away the item seems to vanish, so say where it went.
			if (movedToHiddenCart(next, outcome, cartOpen))
				app.toast(t('in_cart'), { label: t('undo'), run: () => void toggle(item, false) });
			if (list) await refreshItems(list.id);
		} catch {
			app.toast(t('error'));
		} finally {
			delete pending[item.id];
		}
	}

	// Quick add: "2 kg tomatoes, bread" → two items.
	let quick = $state('');
	const units = $derived(t('quantity_units').split(','));
	// Several items in one line are said before Enter, from the same reading Enter uses.
	const preview = $derived.by(() => {
		const items = parseQuickAdd(quick, units, app.locale());
		return items.length > 1
			? t('will_add_many', { count: items.length, items: items.map((i) => i.title).join(', ') })
			: undefined;
	});
	// False when it failed, so the composer gives the typing back.
	async function quickAdd(text: string): Promise<boolean> {
		const parsed = parseQuickAdd(text, units, app.locale());
		if (!parsed.length || !list) return false;
		// Nothing is cut: an item that is too long stays in the field with a message.
		if (parsed.some((p) => itemTooLong(p.title, p.quantity))) {
			app.toast(t('too_long_item'));
			return false;
		}
		const listId = list.id;
		const started = addBatch(
			adding,
			parsed.map((item) => ({
				listId,
				title: item.title,
				...(item.quantity && { quantity: item.quantity }),
			})),
		);
		adding = started.state;
		const { batch } = started;
		try {
			const { outcome, already, addedIds } = await addItems(
				app,
				{ listId, items: parsed },
				t('label_add', { titles: parsed.map((p) => p.title).join(', ') }),
			);
			if (outcome === 'applied') {
				// The shown rows stay until a read that holds the real ones replaces them.
				adding = saved(adding, batch);
				void refreshItems(listId);
			} else {
				// Kept for later or waiting for approval: those rows show it from now on.
				adding = failed(adding, batch);
			}
			report(outcome);
			if (already.length) sayAlready(already);
			// The new row lands at the bottom, behind the add bar on a phone: bring it into view.
			const last = addedIds.at(-1);
			if (last) revealRow('data-item-id', last);
			return true;
		} catch {
			adding = failed(adding, batch);
			app.toast(t('add_failed'));
			return false;
		}
	}

	// An add that found its items still on the list changes nothing to see, so it says so and
	// points at the row that was there all along.
	let spotlight = $state<string | null>(null);
	let spotlightTimer: ReturnType<typeof setTimeout> | undefined;
	function sayAlready(already: AlreadyOnList[]) {
		const [first] = already;
		if (!first) return;
		app.toast(
			already.length > 1
				? t('already_on_list_many', { count: already.length })
				: first.quantityChanged && first.quantity
					? t('already_on_list_quantity', { title: first.title, quantity: first.quantity })
					: t('already_on_list', { title: first.title }),
		);
		spotlight = first.id;
		clearTimeout(spotlightTimer);
		spotlightTimer = setTimeout(() => (spotlight = null), 2400);
		void tick().then(() =>
			document
				.querySelector(`[data-item-id="${CSS.escape(first.id)}"]`)
				?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }),
		);
	}

	// Item editor: a side panel, or a sheet on phones; opened from the row's menu.
	let editing = $state<{ id: string; title: string; quantity: string; category: Category } | null>(
		null,
	);
	let snapshot = '';
	const dirty = $derived(editing !== null && JSON.stringify(editing) !== snapshot);
	let editForm = $state<HTMLFormElement | null>(null);
	let showEditErrors = $state(false);
	const itemTooLong = (title: string, quantity: string | null | undefined) =>
		title.trim().length > SHOPPING_TITLE_MAX ||
		(quantity ?? '').trim().length > SHOPPING_QUANTITY_MAX;
	function edit(item: ShoppingItem) {
		showEditErrors = false;
		editing = {
			id: item.id,
			title: item.title,
			quantity: item.quantity ?? '',
			category: item.category,
		};
		snapshot = JSON.stringify(editing);
	}
	async function saveEdit(event: SubmitEvent) {
		event.preventDefault();
		if (!editing) return;
		showEditErrors = true;
		if (!editing.title.trim() || itemTooLong(editing.title, editing.quantity)) {
			void focusFirstInvalid(event.currentTarget);
			return;
		}
		try {
			report(
				await updateItem(editing.id, {
					title: editing.title.trim(),
					quantity: editing.quantity.trim() || null,
					category: editing.category,
				}),
			);
			editing = null;
		} catch {
			app.toast(t('error'));
		}
	}
	async function removeItem(id: string) {
		try {
			report(await deleteItem(id), t('deleted'));
			editing = null;
		} catch {
			app.toast(t('error'));
		}
	}
	/** Delete from the row's menu: gone at once, with Undo (puts it back). */
	async function removeWithUndo(item: ShoppingItem) {
		const listId = list?.id;
		try {
			const outcome = await deleteItem(item.id);
			if (outcome !== 'applied') return report(outcome, t('deleted'));
			app.toast(
				t('deleted'),
				listId
					? {
							label: t('undo'),
							run: () => void restoreItem(item.id).catch(() => app.toast(t('error'))),
						}
					: undefined,
			);
		} catch {
			app.toast(t('error'));
		}
	}
	const rowItems = (item: ShoppingItem): MenuItem[] => [
		...(mayEdit
			? [
					{
						id: 'edit',
						label: editLabel(app, 'lists.updateShoppingItem', t('edit_item')),
						icon: pencilIcon,
						onselect: () => edit(item),
					},
				]
			: []),
		...(mayDelete(item.id, menuFor === item.id)
			? [
					{
						id: 'delete',
						label: removal(
							'lists.deleteShoppingItem',
							t('delete_item'),
							'',
							menuFor === item.id ? { id: item.id } : undefined,
						).label,
						icon: trashIcon,
						danger: true,
						onselect: () => void removeWithUndo(item),
					},
				]
			: []),
	];
	let showBought = $state(false);

	// From 44 rem of width the cart is a column beside the list, open; narrower it is folded under
	// the list. Only with something in it: never a half-empty column. Measured in rem (`need`), so
	// larger text asks for more room.
	let width = $state(0);
	let need = $state(0);
	const twoColumns = $derived(need > 0 && width >= need && bought.length > 0);
	const cartOpen = $derived(twoColumns || showBought);

	// List management: "+" adds a list, the list's ⋯ renames or removes it. The name is typed in
	// place of the chips; removing asks first.
	let listForm = $state<{ mode: 'new' | 'rename'; name: string } | null>(null);
	let confirmRemove = $state(false);
	const listName = (l: ShoppingList) => l.name || t('default_list');
	const listItems = $derived<MenuItem[]>(
		list
			? [
					...(mayRenameList
						? [
								{
									id: 'rename',
									label: t('rename_list'),
									icon: pencilIcon,
									onselect: () => (listForm = { mode: 'rename', name: listName(list) }),
								},
							]
						: []),
					...(lists.length > 1 && mayArchiveList
						? [
								{
									id: 'remove',
									label: removal('lists.archiveShoppingList', t('remove_list'), '').label,
									icon: trashIcon,
									danger: true,
									onselect: () => (confirmRemove = true),
								},
							]
						: []),
				]
			: [],
	);
	function focusOnMount(node: HTMLInputElement) {
		node.focus();
		node.select();
	}
	async function saveList(event: SubmitEvent) {
		event.preventDefault();
		if (!listForm || !listForm.name.trim()) return;
		try {
			if (listForm.mode === 'new') {
				const { outcome, id } = await createList(listForm.name.trim());
				report(outcome);
				if (id) selectedId = id;
			} else if (list) {
				report(await renameList(list.id, listForm.name.trim()));
			}
			listForm = null;
		} catch (e) {
			const taken =
				isApiError(e) &&
				typeof e.details === 'object' &&
				e.details !== null &&
				'reason' in e.details &&
				e.details.reason === 'name_taken';
			app.toast(taken ? t('list_name_taken') : t('error'));
		}
	}
	async function removeList() {
		if (!list) return;
		try {
			report(await archiveList(list.id), t('deleted'));
			selectedId = null;
			listForm = null;
			confirmRemove = false;
		} catch {
			app.toast(t('error'));
		}
	}

	async function clear(listId: string) {
		try {
			report(await clearBought(listId));
			showBought = false;
		} catch {
			app.toast(t('error'));
		}
	}
</script>

{#snippet deleteItemButton()}
	{#if editing && mayDelete(editing.id, true)}
		<ConfirmButton
			{...removal(
				'lists.deleteShoppingItem',
				t('delete'),
				t('delete_confirm'),
				editing ? { id: editing.id } : undefined,
			)}
			onconfirm={() => removeItem(editing?.id ?? '')}
		/>
	{/if}
{/snippet}
{#snippet pencilIcon()}<Pencil class="size-4" />{/snippet}
{#snippet trashIcon()}<Trash2 class="size-4" />{/snippet}

{#snippet itemBody(item: ShoppingItem, done: boolean)}
	{#if mayTick}
		<span
			class="grid size-7 shrink-0 place-items-center rounded-full border-2 transition-colors motion-reduce:transition-none {done
				? 'bg-now text-on-color border-transparent'
				: 'border-ink-soft/55 text-transparent'}"
		>
			<Check class="size-4" strokeWidth={3} />
		</span>
	{:else if done}
		<span class="bg-now text-on-color grid size-7 shrink-0 place-items-center rounded-full">
			<Check class="size-4" strokeWidth={3} />
		</span>
	{:else}
		<span class="grid size-7 shrink-0 place-items-center" aria-hidden="true">
			<span class="bg-ink-soft/55 size-2 rounded-full"></span>
		</span>
	{/if}
	<span class="min-w-0 truncate text-base font-semibold {done ? 'line-through' : ''}"
		>{item.title}</span
	>
	{#if isWaiting(item)}
		<span class="text-ink-soft shrink-0 text-xs font-semibold" data-testid="waiting-mark"
			>{t('waiting_to_send')}</span
		>
	{/if}
	<AwaitingMark id={item.id} />
	{#if item.quantity}
		<span
			class="bg-idle text-ink-soft ms-auto shrink-0 rounded-full px-2.5 py-0.5 text-[0.8125rem] font-semibold tabular-nums"
			>{item.quantity}</span
		>
	{/if}
{/snippet}

{#snippet itemRow(item: ShoppingItem)}
	{@const done = isDone(item)}
	<div
		class="flex min-h-[52px] items-center rounded-[var(--r-ctl)] transition-shadow motion-reduce:transition-none {done
			? 'text-ink-soft'
			: 'text-ink'} {spotlight === item.id ? 'ring-ink ring-2 ring-inset' : ''}"
		data-item-id={item.id}
	>
		{#if mayTick}
			<button
				type="button"
				onclick={() => toggle(item)}
				aria-pressed={done}
				class="flex min-h-[52px] min-w-0 flex-1 items-center gap-3 py-2 ps-3 pe-2 text-start"
			>
				{@render itemBody(item, done)}
			</button>
		{:else}
			<!-- A role that cannot tick sees the list, not check circles that never work. -->
			<div class="flex min-h-[52px] min-w-0 flex-1 items-center gap-3 py-2 ps-3 pe-2 text-start">
				{@render itemBody(item, done)}
			</div>
		{/if}
		{#if !done && (rowItems(item).length > 0 || menuFor === item.id)}
			<span class="me-1 shrink-0">
				<Menu
					bind:open={
						() => menuFor === item.id,
						(open) => (menuFor = open ? item.id : menuFor === item.id ? null : menuFor)
					}
					items={rowItems(item)}
					label={t('options_for', { title: item.title })}
					title={item.title}
					cancelLabel={t('cancel')}
				>
					{#snippet trigger({ attrs })}
						<IconButton label={t('options_for', { title: item.title })} {...attrs}>
							<MoreHorizontal class="size-5" />
						</IconButton>
					{/snippet}
				</Menu>
			</span>
		{/if}
	</div>
{/snippet}

{#snippet viewOnly()}
	<ViewOnly />
{/snippet}

{#snippet newList()}
	<Button variant="outline" onclick={() => (listForm = { mode: 'new', name: '' })}
		><Plus class="size-4" aria-hidden="true" />{t('new_list')}</Button
	>
{/snippet}

{#snippet listMenuTrigger(attrs: Record<string, unknown>)}
	<IconButton label={t('list_options', { name: list ? listName(list) : '' })} {...attrs}>
		<MoreHorizontal class="size-5" />
	</IconButton>
{/snippet}

<Page template="list">
	<div class="@container" bind:clientWidth={width}>
		<div class="relative h-0 overflow-hidden" aria-hidden="true">
			<div class="invisible absolute h-0 w-[44rem]" bind:offsetWidth={need}></div>
		</div>
		<ListsHeader
			page="shopping"
			subtitle={list && (toGet || bought.length)
				? t('shopping_summary', { list: listName(list), count: toGet, done: bought.length })
				: undefined}
			actions={wide.current && mayCreateList && !listForm
				? newList
				: mayAdd || mayTick
					? undefined
					: viewOnly}
		/>

		<div class="grid gap-6">
			<!-- The lists, or a list's name being typed in their place. -->
			{#if listForm}
				{@const form = listForm}
				<form onsubmit={saveList} class="flex flex-wrap items-center gap-2">
					<Label for="list-name" class="sr-only">{t('list_name')}</Label>
					<Input
						id="list-name"
						bind:value={form.name}
						maxlength={LIST_NAME_MAX}
						required
						autocomplete="off"
						placeholder={t('list_name_placeholder')}
						class="bg-surface shadow-lit h-11 min-w-0 flex-1 basis-56 rounded-full border-0 px-4 text-base"
						onkeydown={(e) => {
							if (e.key === 'Escape') listForm = null;
						}}
						{@attach focusOnMount}
					/>
					<div class="flex items-center gap-1">
						<Button type="submit"
							>{app.approval(
								form.mode === 'new' ? 'lists.createShoppingList' : 'lists.renameShoppingList',
							)?.saveLabel ?? (form.mode === 'new' ? t('create') : t('save'))}</Button
						>
						<Button type="button" variant="ghost" onclick={() => (listForm = null)}
							>{t('cancel')}</Button
						>
					</div>
				</form>
			{:else}
				<div
					class="-mx-4 flex items-center gap-2 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:flex-wrap md:overflow-visible md:px-0"
					role="group"
					aria-label={t('lists_label')}
				>
					<!-- Chips only when there is a list to switch to: a single pressed chip with a count
					     reads like a filter, so one list is just its name. -->
					{#if lists.length > 1}
						{#each lists as l (l.id)}
							<Chip
								on={l.id === list?.id}
								count={l.openCount || undefined}
								onclick={() => (selectedId = l.id)}
								title={listName(l)}
								class="max-w-56 shrink-0"
							>
								<span class="truncate">{listName(l)}</span>
							</Chip>
						{/each}
					{:else if list}
						<span class="text-ink max-w-56 shrink-0 truncate px-1 text-base font-semibold"
							>{listName(list)}</span
						>
					{/if}
					{#if mayCreateList && !wide.current}
						<!-- Written out: a bare "+" beside the list's name reads as "add an item". -->
						<Chip
							variant="preset"
							class="shrink-0"
							onclick={() => (listForm = { mode: 'new', name: '' })}
						>
							{#snippet lead()}<Plus />{/snippet}
							{t('new_list')}
						</Chip>
					{/if}
					{#if list && listItems.length > 0}
						<span class="shrink-0">
							<Menu
								items={listItems}
								label={t('list_options', { name: listName(list) })}
								title={listName(list)}
								cancelLabel={t('cancel')}
							>
								{#snippet trigger({ attrs })}{@render listMenuTrigger(attrs)}{/snippet}
							</Menu>
						</span>
					{/if}
				</div>
			{/if}

			<!-- The add field: on a phone fixed above the tab bar, within the thumb's reach. -->
			{#if mayAdd}
				<div
					class="from-wall via-wall pointer-events-none fixed inset-x-0 bottom-[calc(var(--fab-bottom,0px)+env(safe-area-inset-bottom)+var(--preview-bar-height,0px))] z-20 bg-gradient-to-t from-60% to-transparent px-4 pt-5 pb-3 md:pointer-events-auto md:static md:z-auto md:bg-none md:p-0"
					data-dock
				>
					<div class="pointer-events-auto">
						<Composer
							bind:value={quick}
							size="lg"
							label={t('add_item')}
							placeholder={t('add_item_placeholder')}
							disabled={!list}
							limit={SHOPPING_TITLE_MAX}
							tooLong={(_, { length, max }) => t('too_long', { length, max })}
							measure={(text) => longestTitle(text, units, app.locale())}
							note={preview}
							onsubmit={quickAdd}
						/>
					</div>
				</div>
			{/if}

			<div
				class="grid items-start gap-8 {twoColumns
					? 'grid-cols-[minmax(0,1fr)_minmax(15rem,20rem)]'
					: ''}"
			>
				<div class="grid min-w-0 gap-6">
					{#if loadError}
						<LoadFailed onretry={retryLoad} />
					{:else if itemsLoaded && open.length === 0 && waitingAdds.length === 0}
						<div
							class="text-ink-soft flex flex-col items-center gap-2 py-6 text-center"
							data-testid="empty-state"
						>
							<EmptyArt name="shopping" />
							<p class="max-w-[34ch] text-[0.9375rem] leading-snug text-pretty">
								{#if bought.length}
									<span class="text-ink font-semibold">{t('all_in_cart')}</span>
								{:else}
									<span class="text-ink font-semibold">{t('list_empty')}</span>
									{mayAdd ? t('list_empty_hint') : ''}
								{/if}
							</p>
						</div>
					{/if}

					{#if waitingAdds.length || sections.length}
						<h2
							class="font-title text-ink -mb-3 flex min-h-11 items-center gap-2 text-[1.1875rem] font-bold"
						>
							{t('to_get_label')}
							<span class="text-ink-soft font-sans text-[0.9375rem] font-medium">{toGet}</span>
						</h2>
						<ul
							class="bg-surface divide-line border-line shadow-lit grid grid-cols-[minmax(0,1fr)] divide-y rounded-[var(--r-card)] border"
							aria-label={t('to_get_label')}
						>
							{#if waitingAdds.length}
								<li>
									<ul
										class="divide-line grid grid-cols-[minmax(0,1fr)] divide-y"
										aria-label={app.t('app:draft_waiting')}
									>
										{#each waitingAdds as item (item.id)}
											<li
												class="flex min-h-[52px] items-center gap-3 ps-4 pe-4"
												data-testid="queued-item"
											>
												<span class="min-w-0 truncate text-base font-semibold">{item.title}</span>
												<span class="text-ink-soft ms-auto shrink-0 text-xs font-semibold"
													>{item.mark}</span
												>
												{#if item.quantity}
													<span
														class="bg-idle text-ink-soft shrink-0 rounded-full px-2.5 py-0.5 text-[0.8125rem] font-semibold"
														>{item.quantity}</span
													>
												{/if}
											</li>
										{/each}
									</ul>
								</li>
							{/if}
							{#each sections as section (section.category)}
								<li>
									<section aria-label={catLabel(section.category)}>
										{#if sections.length > 1 || waitingAdds.length}
											<h2 class="text-ink-soft px-4 pt-3.5 pb-1 text-[0.8125rem] font-bold">
												{catLabel(section.category)}
											</h2>
										{/if}
										<ul class="divide-line grid grid-cols-[minmax(0,1fr)] divide-y">
											{#each section.items as item (item.id)}
												<li transition:move={{ id: item.id }}>{@render itemRow(item)}</li>
											{/each}
										</ul>
									</section>
								</li>
							{/each}
						</ul>
					{/if}
				</div>

				{#snippet clearCart()}
					{#if list && mayClear}
						{@const listId = list.id}
						<span class="ms-auto text-[0.8125rem]"
							><ConfirmButton
								{...removal('lists.clearBought', t('clear_cart'), t('clear_bought_confirm'))}
								onconfirm={() => clear(listId)}
							/></span
						>
					{/if}
				{/snippet}

				{#if bought.length}
					<section class="grid gap-2" aria-label={t('in_cart')}>
						<div class="flex min-h-11 flex-wrap items-center gap-x-2">
							{#if twoColumns}
								<h2 class="font-title text-ink flex items-center gap-2 text-[1.1875rem] font-bold">
									{t('in_cart')}
									<span class="text-ink-soft font-sans text-[0.9375rem] font-medium"
										>{bought.length}</span
									>
								</h2>
							{:else}
								<button
									type="button"
									class="font-title text-ink flex min-h-11 items-center gap-1.5 text-start text-[1.1875rem] font-bold"
									aria-expanded={showBought}
									onclick={() => (showBought = !showBought)}
								>
									<ChevronRight
										class="size-4 transition-transform motion-reduce:transition-none {showBought
											? 'rotate-90'
											: ''}"
									/>
									<span>{t('in_cart')}</span>
									<span class="text-ink-soft font-sans text-[0.9375rem] font-medium"
										>{bought.length}</span
									>
								</button>
							{/if}
							{#if !twoColumns}{@render clearCart()}{/if}
						</div>
						{#if cartOpen}
							<ul
								class="bg-surface divide-line border-line shadow-lit grid grid-cols-[minmax(0,1fr)] divide-y rounded-[var(--r-card)] border"
							>
								{#each bought as item (item.id)}
									<li transition:move={{ id: item.id }}>{@render itemRow(item)}</li>
								{/each}
							</ul>
						{/if}
						{#if twoColumns}<div class="flex">{@render clearCart()}</div>{/if}
					</section>
				{/if}
			</div>
			<!-- Room for the add field above the tab bar. -->
			<div class="h-8 md:hidden" aria-hidden="true"></div>
		</div>
	</div>
</Page>

<Dialog
	open={confirmRemove && list !== null}
	title={t('remove_list_title', { name: list ? listName(list) : '' })}
	description={t('remove_list_hint')}
	onclose={() => (confirmRemove = false)}
>
	{#snippet actions()}
		<Button variant="ghost" onclick={() => (confirmRemove = false)}>{t('cancel')}</Button>
		<Button variant="danger" data-armed="true" onclick={removeList}
			>{removal('lists.archiveShoppingList', t('remove_list'), '').label}</Button
		>
	{/snippet}
</Dialog>

<SidePanel
	open={editing !== null}
	title={t('edit_item')}
	onclose={() => (editing = null)}
	closeLabel={t('close')}
	cancelLabel={t('cancel')}
	saveLabel={t('save')}
	onsave={() => editForm?.requestSubmit()}
	approval={editing ? app.approval('lists.updateShoppingItem', { id: editing.id }) : undefined}
	danger={editing ? deleteItemButton : undefined}
	{dirty}
	discard={{
		title: t('discard_title'),
		description: t('discard_hint'),
		keep: t('discard_keep'),
		discard: t('discard_confirm'),
	}}
>
	{#if editing}
		<form bind:this={editForm} onsubmit={saveEdit} class="grid gap-5" novalidate>
			<div class="grid gap-1.5">
				<Label for="item-title">{t('field_title')}</Label>
				<Input
					id="item-title"
					bind:value={editing.title}
					required
					aria-invalid={showEditErrors &&
					(!editing.title.trim() || lengthState(editing.title, SHOPPING_TITLE_MAX).over)
						? 'true'
						: undefined}
					aria-describedby={showEditErrors && !editing.title.trim()
						? fieldErrorId('item-title')
						: undefined}
					autocomplete="off"
				/>
				<FieldError
					for="item-title"
					error={showEditErrors && !editing.title.trim() ? FIELD_REASON.name : undefined}
				/>
				<LimitCounter
					text={editing.title}
					max={SHOPPING_TITLE_MAX}
					tooLong={(_, { length, max }) => t('too_long', { length, max })}
				/>
			</div>
			<div class="grid gap-1.5">
				<Label for="item-quantity"
					>{t('field_quantity')}
					<span class="text-ink-soft font-normal">{t('optional')}</span></Label
				>
				<Input
					id="item-quantity"
					bind:value={editing.quantity}
					aria-invalid={showEditErrors && lengthState(editing.quantity, SHOPPING_QUANTITY_MAX).over
						? 'true'
						: undefined}
					autocomplete="off"
				/>
				<LimitCounter
					text={editing.quantity}
					max={SHOPPING_QUANTITY_MAX}
					tooLong={(_, { length, max }) => t('too_long', { length, max })}
				/>
			</div>
			<div class="grid gap-1.5">
				<Label for="item-category">{t('field_category')}</Label>
				<SelectField id="item-category" bind:value={editing.category}>
					{#each CATEGORIES as category (category)}<option value={category}
							>{catLabel(category)}</option
						>{/each}
				</SelectField>
			</div>
			<button type="submit" class="sr-only" tabindex="-1" aria-hidden="true">{t('save')}</button>
		</form>
	{/if}
</SidePanel>
