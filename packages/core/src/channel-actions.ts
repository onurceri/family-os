import {
	type Actor,
	BACKUP_RUN_JOB,
	BackupEncryptionChoiceSchema,
	BackupEncryptionStatusSchema,
	type BackupSettingsAdmin,
	BackupTargetEditSchema,
	BackupTargetStatusSchema,
	defineAction,
	EMAIL_POLL_JOB,
	EmailSenderInputSchema,
	EmailSenderSchema,
	type EmailSettingsAdmin,
	FamosError,
	personPresent,
	type TelegramLinkAdmin,
} from '@famos/sdk';
import { z } from 'zod';
import { CORE_CAPABILITIES } from './core-capabilities.ts';
import { emailStatusChanged, telegramLinkChanged } from './core-events.ts';
import { MemberIdSchema } from './core-extension/member-rows.ts';

/**
 * What an admin chooses about backups and the family mailbox, and a member's Telegram link:
 * running a backup now, how backups are encrypted (but not a passphrase), a target's name,
 * retention and switch, removing a target, disconnecting the mailbox, who may mail the Inbox,
 * checking now, and unlinking Telegram. The credentials stay routes (a target's sealed settings,
 * the passphrase, the mailbox password, the bot token), because an action's answer is kept for
 * replays. The capabilities are critical, or for a member's own link one that is theirs alone, and
 * none of these has AI hints, so the AI never runs nor proposes one.
 */

const TargetId = z.string().min(1).max(80);
const targetRow = (input: { targetId: string }) => ({
	table: 'backup_targets',
	id: input.targetId,
});

export function createChannelActions(deps: {
	backups: BackupSettingsAdmin;
	email: EmailSettingsAdmin;
	telegram: TelegramLinkAdmin;
}) {
	/** A person acting directly: an app, the AI and the system never manage these. */
	const person = (actor: Actor) => {
		if (!personPresent(actor)) throw new FamosError('forbidden', 'Only members can do this');
		return actor;
	};

	const runBackup = defineAction({
		id: 'core.runBackup',
		draftTitle: 'app:draft_title_run_backup',
		ai: {
			agentsOnly: true,
			thing: 'core.backups',
			description: 'Back up now: write a backup and send it to the enabled targets',
		},
		title: 'Back up now: write a backup and send it to the enabled targets',
		input: z.object({}),
		output: z.object({ queued: z.literal(true) }),
		requires: CORE_CAPABILITIES.settingsManage.id,
		approval: 'ai',
		async run(uow) {
			person(uow.actor);
			// Pressing the button twice queues one backup. The writing is a job on the long lane,
			// so no request waits for it.
			await uow.enqueue(BACKUP_RUN_JOB, {}, { dedupeKey: BACKUP_RUN_JOB });
			return { queued: true as const };
		},
	});

	const setBackupEncryption = defineAction({
		id: 'core.setBackupEncryption',
		// A key the family does not hold would leave every later backup impossible to restore, and
		// a change forgets a stored passphrase for good: an admin chooses it in FamilyOS.
		agent: {
			never:
				'Which key protects the backups is chosen by an admin in FamilyOS; a wrong one leaves backups no one can restore.',
		},
		title:
			'Choose how backups are encrypted before they leave the server (a passphrase is set apart)',
		input: BackupEncryptionChoiceSchema,
		output: BackupEncryptionStatusSchema,
		requires: CORE_CAPABILITIES.settingsManage.id,
		approval: 'never',
		target: () => ({ table: 'backup_settings', id: '1' }),
		async prepare(input, actor) {
			person(actor);
			if (input.mode === 'recipient' && !(await deps.backups.isRecipient(input.recipient)))
				throw new FamosError('bad_request', 'This is not an age public key (it starts with age1)');
			return null;
		},
		async run(uow, input) {
			person(uow.actor);
			return deps.backups.in(uow.db).setEncryption(input);
		},
	});

	const updateBackupTarget = defineAction({
		id: 'core.updateBackupTarget',
		draftTitle: 'app:draft_title_update_backup_target',
		ai: {
			agentsOnly: true,
			thing: 'core.backups',
			description: 'Rename a backup target, change how many copies it keeps, or pause it',
		},
		title: 'Rename a backup target, change how many copies it keeps, or pause it',
		input: BackupTargetEditSchema.extend({ targetId: TargetId }),
		output: BackupTargetStatusSchema,
		requires: CORE_CAPABILITIES.settingsManage.id,
		approval: 'ai',
		target: targetRow,
		async run(uow, { targetId, ...patch }) {
			person(uow.actor);
			return deps.backups.in(uow.db).updateTarget(targetId, patch);
		},
	});

	const deleteBackupTarget = defineAction({
		id: 'core.deleteBackupTarget',
		draftTitle: 'app:draft_title_delete_backup_target',
		ai: {
			agentsOnly: true,
			thing: 'core.backupsRemove',
			description: 'Remove a backup target (files already uploaded stay where they are)',
		},
		title: 'Remove a backup target (files already uploaded stay where they are)',
		input: z.object({ targetId: TargetId }),
		output: z.object({ targetId: z.string() }),
		requires: CORE_CAPABILITIES.settingsManage.id,
		approval: 'ai',
		target: targetRow,
		async run(uow, { targetId }) {
			person(uow.actor);
			await deps.backups.in(uow.db).removeTarget(targetId);
			return { targetId };
		},
	});

	const disconnectEmail = defineAction({
		id: 'core.disconnectEmail',
		draftTitle: 'app:draft_title_disconnect_email',
		ai: {
			agentsOnly: true,
			thing: 'core.backupsRemove',
			description: 'Forget the family mailbox and its password (the allowed senders stay)',
		},
		title: 'Forget the family mailbox and its password (the allowed senders stay)',
		input: z.object({}),
		output: z.object({}),
		requires: CORE_CAPABILITIES.settingsManage.id,
		approval: 'ai',
		target: () => ({ table: 'email_settings', id: '1' }),
		async run(uow) {
			person(uow.actor);
			await deps.email.in(uow.db).disconnect();
			uow.emit(emailStatusChanged, {});
			return {};
		},
	});

	const addEmailSender = defineAction({
		id: 'core.addEmailSender',
		draftTitle: 'app:draft_title_add_email_sender',
		ai: {
			agentsOnly: true,
			thing: 'core.mail',
			description:
				'Let an address mail the Inbox, as one member (replaces the entry of the same address)',
		},
		title: 'Let an address mail the Inbox, as one member (replaces the entry of the same address)',
		input: EmailSenderInputSchema,
		output: EmailSenderSchema,
		requires: CORE_CAPABILITIES.settingsManage.id,
		approval: 'ai',
		// It adds an address as often as it replaces one.
		target: (input) => ({
			table: 'email_senders',
			idColumn: 'address',
			id: input.address,
			mayBeNew: true,
		}),
		async run(uow, input) {
			person(uow.actor);
			// Mail from this address acts as that member's share, so it must be someone in the family.
			if (!(await uow.family.members()).some((m) => m.id === input.memberId))
				throw new FamosError('bad_request', 'Choose a member of the family');
			const sender = await deps.email.in(uow.db).addSender(input);
			uow.emit(emailStatusChanged, {});
			return sender;
		},
	});

	const removeEmailSender = defineAction({
		id: 'core.removeEmailSender',
		draftTitle: 'app:draft_title_remove_email_sender',
		ai: {
			agentsOnly: true,
			thing: 'core.backupsRemove',
			description: 'Stop accepting mail from an address',
		},
		title: 'Stop accepting mail from an address',
		input: z.object({ address: z.string().trim().toLowerCase().min(1).max(320) }),
		output: z.object({ address: z.string() }),
		requires: CORE_CAPABILITIES.settingsManage.id,
		approval: 'ai',
		target: (input) => ({ table: 'email_senders', idColumn: 'address', id: input.address }),
		async run(uow, { address }) {
			person(uow.actor);
			await deps.email.in(uow.db).removeSender(address);
			uow.emit(emailStatusChanged, {});
			return { address };
		},
	});

	const checkEmailNow = defineAction({
		id: 'core.checkEmailNow',
		draftTitle: 'app:draft_title_check_email_now',
		ai: {
			agentsOnly: true,
			thing: 'core.mail',
			description: 'Check the family mailbox now (the worker does it in the background)',
		},
		title: 'Check the family mailbox now (the worker does it in the background)',
		input: z.object({}),
		output: z.object({ queued: z.literal(true) }),
		requires: CORE_CAPABILITIES.settingsManage.id,
		approval: 'ai',
		async run(uow) {
			person(uow.actor);
			await uow.enqueue(EMAIL_POLL_JOB, {}, { dedupeKey: EMAIL_POLL_JOB });
			return { queued: true as const };
		},
	});

	const unlinkTelegram = defineAction({
		id: 'core.unlinkTelegram',
		draftTitle: 'app:draft_title_unlink_telegram',
		ai: {
			agentsOnly: true,
			thing: 'core.myRemove',
			addressToMember: true,
			description: 'Unlink my Telegram account',
		},
		title: 'Unlink my Telegram account',
		input: z.object({}),
		output: z.object({}),
		// Everyone may end the link of their own account; it changes nothing for anyone else.
		requires: CORE_CAPABILITIES.notificationsReceive.id,
		approval: 'ai',
		async run(uow) {
			const actor = person(uow.actor);
			await deps.telegram.in(uow.db).unlink(actor.memberId);
			uow.emit(telegramLinkChanged, { memberId: actor.memberId });
			return {};
		},
	});

	const backupTargets = defineAction({
		id: 'core.backupTargets',
		title: 'The backup targets',
		input: z.object({}),
		output: z.object({
			targets: z.array(
				BackupTargetStatusSchema.pick({
					id: true,
					kind: true,
					name: true,
					keep: true,
					enabled: true,
					lastRunAt: true,
					lastResult: true,
				}),
			),
		}),
		readOnly: true,
		requires: CORE_CAPABILITIES.settingsManage.id,
		ai: {
			agentsOnly: true,
			thing: 'core.backups',
			label: 'app:agent_read_backup_targets',
			description:
				'Lists where backups go, by name and kind, with whether each is on and how its last backup went, and the id the target tools take. Never an address or a credential.',
		},
		async run(uow) {
			const targets = await deps.backups.in(uow.db).listTargets();
			return {
				targets: targets.map(({ id, kind, name, keep, enabled, lastRunAt, lastResult }) => ({
					id,
					kind,
					name,
					keep,
					enabled,
					lastRunAt,
					lastResult,
				})),
			};
		},
	});

	const emailSenders = defineAction({
		id: 'core.emailSenders',
		title: 'Who may mail the Inbox',
		input: z.object({}),
		output: z.object({
			senders: z.array(
				z.object({
					address: z.string(),
					memberId: MemberIdSchema,
					label: z.string().nullable(),
				}),
			),
		}),
		readOnly: true,
		requires: CORE_CAPABILITIES.settingsManage.id,
		ai: {
			agentsOnly: true,
			thing: 'core.backupsRemove',
			label: 'app:agent_read_email_senders',
			description:
				'Lists the addresses allowed to mail the Inbox, with the member each acts as and its label, and the address the sender tools take. Never the mailbox or its password.',
		},
		async run(uow) {
			const senders = await deps.email.in(uow.db).listSenders();
			return {
				senders: senders.map(({ address, memberId, label }) => ({
					address,
					memberId: MemberIdSchema.parse(memberId),
					label,
				})),
			};
		},
	});

	return [
		backupTargets,
		emailSenders,
		runBackup,
		setBackupEncryption,
		updateBackupTarget,
		deleteBackupTarget,
		disconnectEmail,
		addEmailSender,
		removeEmailSender,
		checkEmailNow,
		unlinkTelegram,
	];
}
