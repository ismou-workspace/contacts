import type { Contact } from '@ismou-workspace/contacts-contracts';
import {
  CONTACTS_API_PATHS,
  type ContactImport,
  MAX_IMPORT_BYTES,
} from '@ismou-workspace/contacts-contracts/api';
import { fillPath, type ProviderEntityList } from '@ismou-workspace/contracts';
import { createTestImage } from '@ismou-workspace/test-kit/images';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ADA,
  type ContactsTest,
  createContactsTest,
  GRACE,
  json,
  PROVIDED_CONTACTS,
} from './support/contacts-test-app';

const importPath = (importId: string) => fillPath(CONTACTS_API_PATHS.import, { importId });

const card = (name: string, ...lines: string[]) =>
  ['BEGIN:VCARD', 'VERSION:3.0', `FN:${name}`, ...lines, 'END:VCARD'].join('\r\n');

function upload(test: ContactsTest, headers: Record<string, string>, content: string) {
  const form = new FormData();
  form.set('file', new File([content], 'anything.txt'));
  return test.app.request(CONTACTS_API_PATHS.imports, { method: 'POST', headers, body: form });
}

async function contactsOf(test: ContactsTest, ownerId = ADA) {
  const response = test.provider('GET', PROVIDED_CONTACTS, { ownerId });
  const { entities } = await json<ProviderEntityList>(response);
  return entities.map((entity) => entity.data as Contact);
}

afterEach(() => vi.useRealTimers());

describe('imports', () => {
  it('makes contacts from a .vcf file, with their photos, and takes them back', async () => {
    const test = createContactsTest();
    const ada = test.signIn(ADA);
    const png = await createTestImage({ width: 32, height: 32 });
    const photo = Buffer.from(await png.arrayBuffer()).toString('base64');
    const file = [
      card('Grace Hopper', `PHOTO;ENCODING=b;TYPE=PNG:${photo}`),
      card('Alan Turing', 'PHOTO;ENCODING=b;TYPE=PNG:bm90IGFuIGltYWdl'),
      card(''),
    ].join('\r\n');

    const response = await upload(test, ada, file);
    expect(response.status).toBe(200);
    const result = await json<ContactImport>(response);
    expect(result).toMatchObject({ imported: 2, skipped: 1 });
    const imported = await contactsOf(test);
    expect(imported.map((contact) => [contact.firstName, contact.avatar.kind])).toEqual([
      ['Alan Turing', 'generated'],
      ['Grace Hopper', 'file'],
    ]);
    expect(imported[0]?.createdBy).toEqual({ accountId: ADA, appId: 'contacts' });

    // Another account can't take it back.
    const grace = test.signIn(GRACE);
    expect((await test.send(grace, 'DELETE', importPath(result.id ?? ''))).status).toBe(404);
    expect((await test.send(ada, 'DELETE', importPath(result.id ?? ''))).status).toBe(204);
    expect(await contactsOf(test)).toEqual([]);
    expect(test.storage.deleted).toHaveLength(1);
  });

  it('reads a .csv file, and says when it finds nothing', async () => {
    const test = createContactsTest();
    const ada = test.signIn(ADA);
    const csv = 'First name,Last name,E-mail\nGrace,Hopper,grace@navy.example\n';
    expect(await json<ContactImport>(upload(test, ada, csv))).toMatchObject({ imported: 1 });
    expect((await contactsOf(test))[0]?.emails[0]?.address).toBe('grace@navy.example');

    expect(await json<ContactImport>(upload(test, ada, 'nothing here'))).toEqual({
      id: null,
      imported: 0,
      skipped: 0,
    });
  });

  it('can’t be undone a day later', async () => {
    const test = createContactsTest();
    const ada = test.signIn(ADA);
    const { id } = await json<ContactImport>(upload(test, ada, card('Grace Hopper')));
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 25 * 60 * 60 * 1000 });
    const later = test.signIn(ADA);
    expect((await test.send(later, 'DELETE', importPath(id ?? ''))).status).toBe(410);
    await test.app.purge();
    expect((await test.send(later, 'DELETE', importPath(id ?? ''))).status).toBe(404);
  });

  it('refuses a file too large or of too many, and needs to write contacts', async () => {
    const test = createContactsTest();
    const ada = test.signIn(ADA);
    expect((await upload(test, ada, 'x'.repeat(MAX_IMPORT_BYTES + 1))).status).toBe(413);
    const many = Array.from({ length: 5001 }, (_, index) => card(`Person ${index}`)).join('\r\n');
    const tooMany = await upload(test, ada, many);
    expect(tooMany.status).toBe(422);
    expect(await tooMany.json()).toEqual({
      error: { message: 'This file has more than 5,000 contacts. Split it.' },
    });
    expect(await contactsOf(test)).toEqual([]);

    const reader = test.signIn(GRACE, ['contacts.contact:read']);
    expect((await upload(test, reader, card('Grace'))).status).toBe(403);
  });
});
