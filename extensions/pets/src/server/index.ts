import { defineExtension } from '@famos/sdk';
import pkg from '../../package.json' with { type: 'json' };
import de from '../messages/de.json' with { type: 'json' };
import en from '../messages/en.json' with { type: 'json' };
import es from '../messages/es.json' with { type: 'json' };
import nl from '../messages/nl.json' with { type: 'json' };
import tr from '../messages/tr.json' with { type: 'json' };
import { petsEdit, petsView } from './capabilities.ts';
import { petsDigest } from './digest.ts';
import {
	addPet,
	addTreatment,
	aiContext,
	archivePet,
	changePet,
	getPet,
	listPets,
	listTreatments,
	petChanged,
	removeTreatment,
	treatmentsForAgents,
	undoTreatment,
	updatePet,
} from './pets.ts';
import { migrations } from './store.ts';
import { treatmentKind } from './understand.ts';

/**
 * Pets: the household's animals with a treatment history. Their duties (vaccines, parasite
 * treatment, check-ups) and papers are kept by `records`, reached only through its actions.
 * The AI learns which pets exist through `pets.aiContext`.
 */
export default defineExtension({
	manifest: pkg.famos,
	messages: { en, tr, de, es, nl },
	migrations,
	recordIds: ['pet'],
	ai: {
		context: aiContext.id,
		kinds: [treatmentKind],
		grants: [
			{ id: 'pets.pets', label: 'pets:agent_thing_pets', what: 'pets:agent_thing_pets_what' },
			{
				id: 'pets.treatments',
				label: 'pets:agent_thing_treatments',
				what: 'pets:agent_thing_treatments_what',
			},
			{
				id: 'pets.remove',
				label: 'pets:agent_thing_remove',
				what: 'pets:agent_thing_remove_what',
				risk: 'high',
				removes: true,
			},
		],
	},
	actions: [
		treatmentsForAgents,
		addPet,
		updatePet,
		changePet,
		archivePet,
		addTreatment,
		removeTreatment,
		undoTreatment,
		aiContext,
		petsDigest,
	],
	routes: [listPets, getPet, listTreatments],
	events: [petChanged],
	capabilities: [petsView, petsEdit],
});
