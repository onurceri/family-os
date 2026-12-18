import {
	type Actor,
	type AiSettingsAdmin,
	defineAction,
	FamosError,
	LimitsSchema,
	PrivacySchema,
	ProviderCreateSchema,
	ProviderEditSchema,
	ProviderRecordSchema,
	personPresent,
	RolesSchema,
	SwitchesSchema,
} from '@famos/sdk';
import { z } from 'zod';
import { CORE_CAPABILITIES } from './core-capabilities.ts';
import { aiModelsChanged } from './core-events.ts';

/**
 * What an admin chooses about the family's AI: its providers, which model does which job, the
 * monthly limits, what the AI may see and what is switched off. A provider's key is the one
 * thing that stays a route: it is a secret, and an action's answer is kept for replays. Every
 * action here needs the critical capability to manage AI, so the AI never runs nor proposes one,
 * and none takes or returns a key.
 */

const ProviderId = z.string().min(1).max(80);
const providerTarget = (input: { providerId: string }) => ({
	table: 'ai_providers',
	id: input.providerId,
});

export function createAiSettingsActions(deps: { settings: AiSettingsAdmin }) {
	/** A person acting directly: an app, the AI and the system never manage these. */
	const person = (actor: Actor): Actor => {
		if (!personPresent(actor)) throw new FamosError('forbidden', 'Only members can do this');
		return actor;
	};

	const addAiProvider = defineAction({
		id: 'core.addAiProvider',
		draftTitle: 'app:draft_title_add_ai_provider',
		ai: {
			agentsOnly: true,
			thing: 'core.ai',
			description: 'Add an AI provider (its key is set apart)',
		},
		title: 'Add an AI provider (its key is set apart)',
		input: ProviderCreateSchema,
		output: ProviderRecordSchema,
		requires: CORE_CAPABILITIES.aiManage.id,
		approval: 'ai',
		async run(uow, input) {
			person(uow.actor);
			return deps.settings.in(uow.db).createProvider(input);
		},
	});

	const updateAiProvider = defineAction({
		id: 'core.updateAiProvider',
		draftTitle: 'app:draft_title_update_ai_provider',
		ai: {
			agentsOnly: true,
			thing: 'core.ai',
			description:
				'Rename an AI provider or change its address (a new address drops its stored key)',
		},
		title: 'Rename an AI provider or change its address (a new address drops its stored key)',
		input: ProviderEditSchema.extend({ providerId: ProviderId }),
		output: z.object({
			provider: ProviderRecordSchema,
			/** The address moved, so the stored key was dropped and must be entered again. */
			keyDropped: z.boolean(),
		}),
		requires: CORE_CAPABILITIES.aiManage.id,
		approval: 'ai',
		target: providerTarget,
		async run(uow, { providerId, ...patch }) {
			person(uow.actor);
			const edited = await deps.settings.in(uow.db).updateProvider(providerId, patch);
			uow.emit(aiModelsChanged, {});
			return edited;
		},
	});

	const deleteAiProvider = defineAction({
		id: 'core.deleteAiProvider',
		draftTitle: 'app:draft_title_delete_ai_provider',
		ai: {
			agentsOnly: true,
			thing: 'core.aiRemove',
			description: 'Remove an AI provider; the jobs that used it become unset',
		},
		title: 'Remove an AI provider; the jobs that used it become unset',
		input: z.object({ providerId: ProviderId }),
		output: z.object({ providerId: z.string() }),
		requires: CORE_CAPABILITIES.aiManage.id,
		approval: 'ai',
		target: providerTarget,
		async run(uow, { providerId }) {
			person(uow.actor);
			await deps.settings.in(uow.db).deleteProvider(providerId);
			uow.emit(aiModelsChanged, {});
			return { providerId };
		},
	});

	const setAiRoles = defineAction({
		id: 'core.setAiRoles',
		draftTitle: 'app:draft_title_set_ai_roles',
		ai: { agentsOnly: true, thing: 'core.ai', description: 'Choose the model for each AI job' },
		title: 'Choose the model for each AI job',
		input: RolesSchema,
		output: RolesSchema,
		requires: CORE_CAPABILITIES.aiManage.id,
		approval: 'ai',
		async run(uow, input) {
			person(uow.actor);
			const roles = await deps.settings.in(uow.db).setRoles(input);
			// Family search follows the model that embeds.
			uow.emit(aiModelsChanged, {});
			return roles;
		},
	});

	const setAiLimits = defineAction({
		id: 'core.setAiLimits',
		draftTitle: 'app:draft_title_set_ai_limits',
		ai: {
			agentsOnly: true,
			thing: 'core.ai',
			description: 'Set the monthly budget and call limit of the AI',
		},
		title: 'Set the monthly budget and call limit of the AI',
		input: LimitsSchema,
		output: LimitsSchema,
		requires: CORE_CAPABILITIES.aiManage.id,
		approval: 'ai',
		async run(uow, input) {
			person(uow.actor);
			return deps.settings.in(uow.db).setLimits(input);
		},
	});

	const setAiPrivacy = defineAction({
		id: 'core.setAiPrivacy',
		draftTitle: 'app:draft_title_set_ai_privacy',
		ai: {
			agentsOnly: true,
			thing: 'core.ai',
			description: 'Set what the AI may see and how providers must treat it',
		},
		title: 'Set what the AI may see and how providers must treat it',
		input: PrivacySchema,
		output: PrivacySchema,
		requires: CORE_CAPABILITIES.aiManage.id,
		approval: 'ai',
		async run(uow, input) {
			person(uow.actor);
			return deps.settings.in(uow.db).setPrivacy(input);
		},
	});

	const setAiSwitches = defineAction({
		id: 'core.setAiSwitches',
		draftTitle: 'app:draft_title_set_ai_switches',
		ai: {
			agentsOnly: true,
			thing: 'core.ai',
			description: 'Turn the AI, or single AI features, on or off',
		},
		title: 'Turn the AI, or single AI features, on or off',
		input: SwitchesSchema,
		output: SwitchesSchema,
		requires: CORE_CAPABILITIES.aiManage.id,
		approval: 'ai',
		async run(uow, input) {
			person(uow.actor);
			return deps.settings.in(uow.db).setSwitches(input);
		},
	});

	const aiProviders = defineAction({
		id: 'core.aiProviders',
		title: 'The AI providers',
		input: z.object({}),
		output: z.object({
			providers: z.array(ProviderRecordSchema.pick({ id: true, name: true, kind: true })),
		}),
		readOnly: true,
		requires: CORE_CAPABILITIES.aiManage.id,
		ai: {
			agentsOnly: true,
			thing: 'core.ai',
			label: 'app:agent_read_ai_providers',
			description:
				'Lists the AI providers by name and kind, with the id the provider tools take. Never a key or an address.',
		},
		async run(uow) {
			const providers = await deps.settings.in(uow.db).listProviders();
			return { providers: providers.map(({ id, name, kind }) => ({ id, name, kind })) };
		},
	});

	const aiSettings = defineAction({
		id: 'core.aiSettings',
		title: 'The AI settings',
		input: z.object({}),
		output: z.object({
			roles: RolesSchema,
			limits: LimitsSchema,
			privacy: PrivacySchema,
			switches: SwitchesSchema,
		}),
		readOnly: true,
		requires: CORE_CAPABILITIES.aiManage.id,
		ai: {
			agentsOnly: true,
			thing: 'core.ai',
			label: 'app:agent_read_ai_settings',
			description:
				'Shows which model does each AI job (by provider id and model name), the monthly limits, what the AI may see, and whether the AI and single features are on. A change to the models or the switches replaces all of them, so read this first. Never a key or an address.',
		},
		async run(uow) {
			return deps.settings.in(uow.db).current();
		},
	});

	return [
		aiProviders,
		aiSettings,
		addAiProvider,
		updateAiProvider,
		deleteAiProvider,
		setAiRoles,
		setAiLimits,
		setAiPrivacy,
		setAiSwitches,
	];
}
