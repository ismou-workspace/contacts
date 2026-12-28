import { CONTACT_OPERATIONS } from '@ismou-workspace/contacts-contracts';
import { CONTACTS_API_PATHS, type Label } from '@ismou-workspace/contacts-contracts/api';
import {
  APP_PROTOCOL_PATHS,
  EXPORT_CONTENT_TYPE,
  type ProviderEntity,
  type TrashEmptied,
  type UsageAnswer,
} from '@ismou-workspace/contracts';
import { createTestImage } from '@ismou-workspace/test-kit/images';
import { describe, expect, it } from 'vitest';
import {
  ADA,
  type ContactsTest,
  createContactsTest,
  GRACE,
  json,
  PROVIDED_CONTACTS,
  providedOperation,
} from './support/contacts-test-app';

async function accountData(test: ContactsTest, kind: 'usage' | 'export' | 'trash') {
  const routes = {
    usage: ['GET', APP_PROTOCOL_PATHS.usage],
    export: ['GET', APP_PROTOCOL_PATHS.export],
    trash: ['POST', APP_PROTOCOL_PATHS.emptyTrash],
  } as const;
  const [method, path] = routes[kind];
  const token = await test.core.accountDataToken({ accountId: ADA, kind });
  return test.app.request(path, { method, headers: { authorization: `Bearer ${token}` } });
}

const create = (test: ContactsTest, firstName: string, ownerId = ADA) =>
  json<ProviderEntity>(test.provider('POST', PROVIDED_CONTACTS, { ownerId, body: { firstName } }));

describe('the account’s data', () => {
  it('exports its contacts with their photos, and its labels', async () => {
    const test = createContactsTest();
    const grace = await create(test, 'Grace');
    await create(test, 'Alan', GRACE);
    const form = new FormData();
    form.set('file', await createTestImage({ width: 32, height: 32 }));
    await test.provider('PUT', providedOperation(grace.id, CONTACT_OPERATIONS.photo), {
      ownerId: ADA,
      body: form,
    });
    const ada = test.signIn(ADA);
    const label = await json<Label>(
      test.send(ada, 'POST', CONTACTS_API_PATHS.labels, { name: 'Work', color: 'blue' }),
    );
    await test.send(ada, 'PUT', CONTACTS_API_PATHS.memberLabels, {
      member: { providerId: 'contacts', ownerId: ADA, contactId: grace.id },
      labelIds: [label.id],
    });

    const response = await accountData(test, 'export');
    expect(response.headers.get('content-type')).toBe(EXPORT_CONTENT_TYPE);
    const tar = Buffer.from(await response.arrayBuffer()).toString('utf8');
    expect(tar).toContain('contacts.vcf');
    expect(tar).toContain('FN:Grace');
    expect(tar).toContain('PHOTO;ENCODING=b;TYPE=WEBP:');
    expect(tar).not.toContain('Alan');
    expect(tar).toContain('labels.json');
    expect(tar).toMatch(/"name": "Work",\s+"contacts": \[\s+"Grace"/);
  });

  it('tells what it weighs, and empties its trash', async () => {
    const test = createContactsTest();
    const grace = await create(test, 'Grace');
    await create(test, 'Alan');
    const before = await json<UsageAnswer>(accountData(test, 'usage'));
    expect(before.trashBytes).toBe(0);
    expect(before.bytes).toBeGreaterThan(0);

    await test.provider('POST', providedOperation(grace.id, CONTACT_OPERATIONS.trash), {
      ownerId: ADA,
    });
    const trashed = await json<UsageAnswer>(accountData(test, 'usage'));
    expect(trashed.trashBytes).toBeGreaterThan(0);
    expect(trashed.bytes).toBeGreaterThan(trashed.trashBytes);

    const emptied = await json<TrashEmptied>(accountData(test, 'trash'));
    expect(emptied).toEqual({ items: 1, bytes: trashed.trashBytes });
    expect((await json<UsageAnswer>(accountData(test, 'usage'))).trashBytes).toBe(0);
  });
});
