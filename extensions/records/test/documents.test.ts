import { FamosError } from '@famos/sdk';
import type { TestKernel } from '@famos/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RecordDocument } from '../src/contract/index.ts';
import { applied, CAR, createKernel, OTHER_CAR, type Person, person } from './support.ts';

let k: TestKernel;
let admin: Person;

beforeEach(async () => {
	({ k } = await createKernel());
	admin = await person(k, 'admin');
});
afterEach(() => k.close());

const ITEM = 'inbox_item_00000000-0000-7000-8000-000000000001';
const key = (n = 0) => `inbox/${ITEM}/${n}`;
async function store(n: number, text: string) {
	await k.ctx.files.put(key(n), new TextEncoder().encode(text), 'application/pdf');
	// The Inbox lets records read what it files.
	await k.ctx.files.grant(key(n), 'records');
}
const file = (n = 0, name = 'policy.pdf') => ({ key: key(n), name, type: 'application/pdf' });
const attach = (input: Record<string, unknown>, actor = admin.actor) =>
	applied<RecordDocument[]>(
		k,
		'records.attachDocument',
		{ recordId: CAR, recordKind: 'vehicle', files: [file()], ...input },
		actor,
	);
const list = (record = CAR): Promise<RecordDocument[]> =>
	k.route('records.listDocuments').call({ query: { recordId: record } });
async function read(documentId: string): Promise<string> {
	const res = await k.route('records.getDocumentFile').call({ params: { documentId } });
	const chunks: Uint8Array[] = [];
	for await (const chunk of res.stream) chunks.push(chunk);
	return new TextDecoder().decode(Buffer.concat(chunks));
}

describe('documents', () => {
	it('links stored files to a record with a label and an expiry', async () => {
		await store(0, 'policy text');
		await store(1, 'invoice text');
		const docs = await attach({
			files: [file(0), file(1, 'invoice.pdf')],
			label: 'policy',
			expiresOn: '2027-01-01',
			sourceItemId: ITEM,
		});
		expect(docs).toHaveLength(2);
		expect(docs[0]).toMatchObject({
			recordId: CAR,
			name: 'policy.pdf',
			label: 'policy',
			expiresOn: '2027-01-01',
			sourceItemId: ITEM,
			size: 11,
			createdBy: admin.id,
		});
		expect(await list()).toHaveLength(2);
		expect(await list(OTHER_CAR)).toHaveLength(0);
	});

	it('serves a linked file and nothing else', async () => {
		await store(0, 'policy text');
		await store(1, 'not linked');
		const [doc] = await attach({});
		expect(await read((doc as RecordDocument).id)).toBe('policy text');
		const missing = await k
			.route('records.getDocumentFile')
			.call({ params: { documentId: 'record_doc_00000000-0000-7000-8000-000000000099' } })
			.catch((e: unknown) => e);
		expect(missing).toBeInstanceOf(FamosError);
		expect(missing).toMatchObject({ code: 'not_found' });
	});

	it('refuses files that do not exist or are not from the Inbox', async () => {
		await expect(attach({})).rejects.toMatchObject({ code: 'bad_request' });
		await expect(
			attach({ files: [{ key: 'backups/secret', name: 'x', type: 'text/plain' }] }),
		).rejects.toMatchObject({ code: 'bad_request' });
		await expect(
			attach({ files: [{ key: 'inbox/../x/0', name: 'x', type: 'text/plain' }] }),
		).rejects.toMatchObject({ code: 'bad_request' });
	});

	it('cannot read an Inbox file the Inbox did not grant it', async () => {
		await k.ctx.files.put(key(5), new TextEncoder().encode('private'), 'application/pdf');
		await expect(attach({ files: [file(5)] })).rejects.toMatchObject({ code: 'bad_request' });
		const records = k.contextFor('records').files;
		expect(await records.get(key(5))).toBeNull();
		await expect(records.put(key(6), new Uint8Array([1]))).rejects.toMatchObject({
			code: 'forbidden',
		});
		await expect(records.grant(key(5), 'records')).rejects.toMatchObject({ code: 'forbidden' });
	});

	it('attaching the same file twice keeps one link', async () => {
		await store(0, 'policy text');
		await attach({});
		await attach({ label: 'invoice' });
		expect(await list()).toHaveLength(1);
	});

	it('changes label and expiry, and detaches the link but keeps the file', async () => {
		await store(0, 'policy text');
		const [doc] = (await attach({})) as [RecordDocument];
		const updated = await applied<RecordDocument>(
			k,
			'records.updateDocument',
			{ id: doc.id, label: 'receipt', expiresOn: '2028-02-29' },
			admin.actor,
		);
		expect(updated).toMatchObject({ label: 'receipt', expiresOn: '2028-02-29' });
		await applied(k, 'records.detachDocument', { id: doc.id }, admin.actor);
		expect(await list()).toHaveLength(0);
		expect(await k.ctx.files.stat(key(0))).not.toBeNull();
	});

	it('hides and stops serving the papers of an archived record', async () => {
		await store(0, 'policy text');
		const [doc] = (await attach({})) as [RecordDocument];
		await applied(k, 'records.archiveForRecord', { recordId: CAR }, admin.actor);
		expect(await list()).toHaveLength(0);
		await expect(read(doc.id)).rejects.toMatchObject({ code: 'not_found' });
	});

	it('needs records.edit to attach', async () => {
		await store(0, 'policy text');
		const kid = await person(k, 'supervised');
		const guest = await person(k, 'guest');
		await expect(attach({}, kid.actor)).rejects.toMatchObject({ code: 'forbidden' });
		await expect(attach({}, guest.actor)).rejects.toMatchObject({ code: 'forbidden' });
		expect(await list()).toHaveLength(0);
		const [doc] = (await attach({})) as [RecordDocument];
		// Changing a paper is proposed by people who may only suggest.
		const r = await k.runner.invoke('records.detachDocument', { id: doc.id }, kid.actor);
		expect(r.status).toBe('drafted');
		expect(await list()).toHaveLength(1);
	});

	it('opens papers to adults only, unless a role is given them', async () => {
		const member = await person(k, 'member');
		const kid = await person(k, 'supervised');
		const guest = await person(k, 'guest');
		const opens = (who: Person) => k.access.can(who.actor, 'records.papers.view');
		// Both doors to a paper ask for it (the HTTP layer refuses those without it).
		for (const id of ['records.listDocuments', 'records.getDocumentFile'])
			expect(k.registry.routes.find((r) => r.route.operationId === id)?.route.requires).toBe(
				'records.papers.view',
			);
		expect([admin, member, kid, guest].map(opens)).toEqual([true, true, false, false]);
		// Children and guests still see what needs doing on the record.
		expect(k.access.can(kid.actor, 'records.view')).toBe(true);
		const role = await applied<{ id: string }>(
			k,
			'core.createRole',
			{ name: 'Teen', base: 'supervised', overrides: { 'records.papers.view': true } },
			admin.actor,
		);
		expect(opens(await person(k, role.id, 'Zeynep'))).toBe(true);
	});

	it('lists papers to an agent only for someone who may open them', async () => {
		await store(0, 'policy text');
		await attach({});
		const kid = await person(k, 'supervised');
		await expect(
			k.runner.invoke('records.papers', { recordId: CAR }, kid.actor),
		).rejects.toMatchObject({ code: 'forbidden' });
		const seen = await k.runner.invoke<{ papers: unknown[] }>(
			'records.papers',
			{ recordId: CAR },
			admin.actor,
		);
		expect(seen.status === 'applied' && seen.output.papers).toHaveLength(1);
	});

	it('holds a supervised member’s change to a paper as a draft, and refuses a display', async () => {
		await store(0, 'policy text');
		const [doc] = (await attach({ label: 'policy' })) as [RecordDocument];
		const kid = await person(k, 'supervised', 'Elif');
		const input = { id: doc.id, label: 'receipt', expiresOn: '2028-02-29' };
		const r = await k.runner.invoke('records.updateDocument', input, kid.actor);
		expect(r.status).toBe('drafted');
		expect((await list())[0]).toMatchObject({ label: 'policy', expiresOn: null });
		const display = { kind: 'display', deviceId: 'd1', capabilities: ['records.view'] } as never;
		await expect(k.runner.invoke('records.updateDocument', input, display)).rejects.toMatchObject({
			code: 'forbidden',
		});
		expect((await list())[0]?.label).toBe('policy');
		if (r.status !== 'drafted') return;
		await k.runner.approveDraft(r.draftId, admin.actor);
		expect((await list())[0]).toMatchObject({ label: 'receipt', expiresOn: '2028-02-29' });
	});
});
