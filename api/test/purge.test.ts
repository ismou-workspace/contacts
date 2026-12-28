import { CONTACT_OPERATIONS, CONTACT_TYPE_ID } from '@ismou-workspace/contacts-contracts';
import {
  CONTACTS_API_PATHS,
  type Label,
  type LabelList,
} from '@ismou-workspace/contacts-contracts/api';
import type { ProviderEntity } from '@ismou-workspace/contracts';
import { createTestImage } from '@ismou-workspace/test-kit/images';
import { describe, expect, it, vi } from 'vitest';
import {
  ADA,
  createContactsTest,
  json,
  PROVIDED_CONTACTS,
  providedContact,
  providedOperation,
} from './support/contacts-test-app';

const HOUR_MS = 60 * 60 * 1000;

describe('the purge', () => {
  it('deletes for good what was trashed over a day ago', async () => {
    const test = createContactsTest();
    const ada = test.signIn(ADA);
    const contact = await json<ProviderEntity>(
      test.provider('POST', PROVIDED_CONTACTS, { ownerId: ADA, body: { firstName: 'Grace' } }),
    );
    const form = new FormData();
    form.set('file', await createTestImage({ width: 32, height: 32 }));
    await test.provider('PUT', providedOperation(contact.id, CONTACT_OPERATIONS.photo), {
      ownerId: ADA,
      body: form,
    });
    const label = await json<Label>(
      test.send(ada, 'POST', CONTACTS_API_PATHS.labels, { name: 'Work', color: 'blue' }),
    );
    await test.send(ada, 'PUT', CONTACTS_API_PATHS.memberLabels, {
      member: { providerId: 'contacts', ownerId: ADA, contactId: contact.id },
      labelIds: [label.id],
    });
    await test.provider('POST', providedOperation(contact.id, CONTACT_OPERATIONS.trash), {
      ownerId: ADA,
    });
    const members = async () =>
      (await json<LabelList>(test.send(ada, 'GET', CONTACTS_API_PATHS.labels))).labels[0]?.members;
    const status = async () => (await test.provider('GET', providedContact(contact.id))).status;

    await test.app.purge(new Date(Date.now() + 23 * HOUR_MS));
    expect(await status()).toBe(409);
    expect(await members()).toHaveLength(1);

    await test.app.purge(new Date(Date.now() + 25 * HOUR_MS));
    expect(await status()).toBe(410);
    expect(await members()).toEqual([]);
    expect(test.storage.deleted).toHaveLength(1);
    await vi.waitFor(async () =>
      expect(await test.core.changes()).toContainEqual(
        expect.objectContaining({ type: CONTACT_TYPE_ID, id: contact.id, change: 'deleted' }),
      ),
    );
  });
});
