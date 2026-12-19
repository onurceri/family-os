import {
	changePresenter,
	type DraftPresenter,
	draftDate,
	givenFieldRows,
	removalPresenter,
} from '@famos/ui/slots';
import { House, Refrigerator } from '@lucide/svelte';
import type { AddHomeInput, AddItemInput, UpdateItemInput } from '../contract/index.js';

/** How a suggested home reads in the Inbox. */
export const addHomePresenter: DraftPresenter<AddHomeInput> = {
	actionId: 'home.addHome',
	kind: (c) => c.t('home:kind_home'),
	icon: House,
	title: (input) => input.name,
	fields: (input, c) => [
		...(input.address
			? [{ label: c.t('home:field_address'), value: input.address, path: 'address' }]
			: []),
	],
	approveLabel: (c) => c.t('home:draft_approve_add'),
};

/** A thing bought, as the AI reads it from a receipt or warranty card or a person suggests it. */
export const addItemPresenter: DraftPresenter<AddItemInput> = {
	actionId: 'home.addItem',
	kind: (c) => c.t('home:kind_item'),
	icon: Refrigerator,
	title: (input) => (input.homeName ? `${input.name} · ${input.homeName}` : input.name),
	fields: (input, c) => [
		...(input.brand || input.model
			? [
					{
						label: c.t('home:draft_make'),
						value: [input.brand, input.model].filter(Boolean).join(' '),
						path: 'brand',
					},
				]
			: []),
		...(input.purchasedOn
			? [
					{
						label: c.t('home:field_purchased_on'),
						value: draftDate(input.purchasedOn, c),
						path: 'purchasedOn',
					},
				]
			: []),
		...(input.warrantyUntil
			? [
					{
						label: c.t('home:field_warranty_until'),
						value: draftDate(input.warrantyUntil, c),
						path: 'warrantyUntil',
					},
				]
			: []),
	],
	approveLabel: (c) => c.t('home:draft_approve_add'),
};

/** A change to a listed thing, such as an extended warranty. */
export const updateItemPresenter: DraftPresenter<UpdateItemInput & { label?: string }> = {
	actionId: 'home.updateItem',
	kind: (c) => c.t('home:kind_item_change'),
	icon: Refrigerator,
	title: (input, c) => input.itemName || input.label || input.name || c.t('home:kind_item'),
	fields: (input, c) => [
		...(input.warrantyUntil
			? [
					{
						label: c.t('home:field_warranty_until'),
						value: draftDate(input.warrantyUntil, c),
						path: 'warrantyUntil',
					},
				]
			: []),
		...(input.purchasedOn
			? [
					{
						label: c.t('home:field_purchased_on'),
						value: draftDate(input.purchasedOn, c),
						path: 'purchasedOn',
					},
				]
			: []),
		...(input.brand || input.model
			? [
					{
						label: c.t('home:draft_make'),
						value: [input.brand, input.model].filter(Boolean).join(' '),
						path: 'model',
					},
				]
			: []),
	],
	approveLabel: (c) => c.t('home:draft_approve_update'),
};

/** A suggestion to archive a home: its page says it would be removed. */
export const archiveHomePresenter = removalPresenter({
	actionId: 'home.archiveHome',
	kindKey: 'home:kind_home',
	titleKey: 'home:draft_title_archive_home',
	icon: House,
});

/** A suggestion to archive a thing: its page says it would be removed. */
export const archiveItemPresenter = removalPresenter({
	actionId: 'home.archiveItem',
	kindKey: 'home:kind_item',
	titleKey: 'home:draft_title_archive_item',
	icon: Refrigerator,
});

/** A suggestion to archive a service: its page says it would be removed. */
export const archiveServicePresenter = removalPresenter({
	actionId: 'home.archiveService',
	kindKey: 'home:kind_home',
	titleKey: 'home:draft_title_archive_service',
	icon: House,
});

/** A change to a home an agent suggests. */
export const updateHomePresenter = changePresenter<{ home?: { name?: string } }>({
	actionId: 'home.updateHome',
	kindKey: 'home:kind_home',
	titleKey: 'home:draft_title_update_home',
	icon: House,
	name: (input) => input.home?.name,
});

/** A change to some details of a home the assistant or an agent suggests. */
export const changeHomePresenter = changePresenter<
	{ name?: string; homeName?: string } & Record<string, unknown>
>({
	actionId: 'home.changeHome',
	kindKey: 'home:kind_home',
	titleKey: 'home:draft_title_change_home',
	icon: House,
	name: (input) => input.homeName ?? input.name,
	// A row for each detail it changes, "old → new".
	fields: (input, c, before) =>
		givenFieldRows(
			input,
			[
				{ path: 'name', label: c.t('home:field_name') },
				{ path: 'address', label: c.t('home:field_address') },
				{ path: 'tenure', label: c.t('home:field_tenure'), show: (v) => c.t(`home:tenure_${v}`) },
				{ path: 'notes', label: c.t('home:field_notes') },
			],
			before,
		),
});

/** A utility or subscription an agent suggests adding to a home. */
export const addServicePresenter = changePresenter<{ provider?: string }>({
	actionId: 'home.addService',
	kindKey: 'home:kind_home',
	titleKey: 'home:draft_title_add_service',
	icon: House,
	name: (input) => input.provider,
});
