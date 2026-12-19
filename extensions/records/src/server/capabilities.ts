import { defineCapability } from '@famos/sdk';

/** What records protect. Domain extensions can name `records.view` as an audience. */
export const recordsView = defineCapability({
	id: 'records.view',
	label: 'records:cap_view',
	level: 'view',
});
export const recordsEdit = defineCapability({
	id: 'records.edit',
	label: 'records:cap_edit',
	level: 'edit',
});
/**
 * Opening the papers filed on records (policies, deeds, copies of identity cards). Held by adults
 * by default: a record's duties are for everyone in its area, its papers are not.
 */
export const recordsPapersView = defineCapability({
	id: 'records.papers.view',
	label: 'records:cap_papers_view',
	level: 'view',
	defaults: { admin: true, member: true, supervised: false, guest: false },
});
