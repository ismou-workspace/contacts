import { randomUUID } from 'node:crypto';
import {
  CONTACT_OPERATIONS,
  CONTACT_TYPE_ID,
  type Contact,
} from '@ismou-workspace/contacts-contracts';
import {
  CONTACTS_API_PATHS,
  type Label,
  type LabelList,
} from '@ismou-workspace/contacts-contracts/api';
import type { ProviderEntity, ProviderEntityList } from '@ismou-workspace/contracts';
import { createTestImage } from '@ismou-workspace/test-kit/images';
import { describe, expect, it, vi } from 'vitest';
import {
  ADA,
  type ContactsTest,
  createContactsTest,
  GRACE,
  json,
  PROVIDED_CONTACTS,
  PUBLIC_URL,
  providedContact,
  providedOperation,
} from './support/contacts-test-app';

const GRACE_HOPPER = { firstName: 'Grace', lastName: 'Hopper', company: 'US Navy' };
const ALAN_TURING = {
  firstName: 'Alan',
  lastName: 'Turing',
  emails: [{ address: 'alan@example.com', type: 'home' }],
};

const within = (id: string) => ({ type: CONTACT_TYPE_ID, id });

async function create(test: ContactsTest, body: unknown, ownerId = ADA): Promise<ProviderEntity> {
  const response = await test.provider('POST', PROVIDED_CONTACTS, { ownerId, body });
  expect(response.status).toBe(201);
  return json<ProviderEntity>(response);
}

const dataOf = (entity: ProviderEntity) => entity.data as Contact;

async function list(test: ContactsTest, query = '', ownerId = ADA) {
  const response = await test.provider('GET', `${PROVIDED_CONTACTS}${query}`, { ownerId });
  expect(response.status).toBe(200);
  return (await json<ProviderEntityList>(response)).entities;
}

describe('contacts, as a provider', () => {
  it('holds what an address book holds', async () => {
    const test = createContactsTest();
    const created = await create(test, {
      prefix: 'Dr',
      firstName: 'Grace',
      middleName: 'Brewster',
      lastName: 'Hopper',
      nickname: 'Amazing Grace',
      emails: [
        { address: 'grace@navy.example', type: 'work' },
        { address: 'grace@home.example', type: 'custom', label: 'Boat' },
      ],
      phones: [{ number: '+33 6 12 34 56 78', type: 'mobile' }],
      addresses: [{ street: '1 Navy Road', city: 'Arlington', type: 'work' }],
      dates: [{ date: '1930-06-15', type: 'anniversary' }],
      websites: [{ url: 'https://navy.example', type: 'work' }],
      relations: [{ name: 'Vincent', type: 'spouse' }],
      note: 'COBOL.',
    });
    expect(dataOf(created)).toMatchObject({
      fullName: 'Grace Hopper',
      prefix: 'Dr',
      middleName: 'Brewster',
      emails: [
        { address: 'grace@navy.example', type: 'work', label: null },
        { address: 'grace@home.example', type: 'custom', label: 'Boat' },
      ],
      addresses: [{ street: '1 Navy Road', city: 'Arlington', country: null, type: 'work' }],
      relations: [{ name: 'Vincent', type: 'spouse', label: null }],
      note: 'COBOL.',
      favorite: false,
    });
    // Found by any detail, accents and case aside, and by a number written another way.
    for (const search of ['home.example', 'AMÁZING', 'cobol', '06 12', 'vincent arlington']) {
      expect(
        (await list(test, `?search=${encodeURIComponent(search)}`)).map(({ id }) => id),
      ).toEqual([created.id]);
    }
    expect(await list(test, '?search=turing')).toEqual([]);
  });

  it('creates, lists, reads, updates and deletes the owner’s contacts', async () => {
    const test = createContactsTest();

    const created = await create(test, { ...GRACE_HOPPER, birthday: '1906-12-09' });
    expect(created).toMatchObject({
      parentId: null,
      url: `${PUBLIC_URL}/contacts/contacts/${ADA}/${created.id}`,
    });
    expect(dataOf(created)).toMatchObject({
      firstName: 'Grace',
      lastName: 'Hopper',
      birthday: '1906-12-09',
      avatar: { kind: 'generated' },
      // Created by the owner, through the app asking.
      createdBy: { accountId: ADA, appId: 'calendar' },
    });

    await create(test, ALAN_TURING);
    expect((await list(test)).map((entity) => dataOf(entity).firstName)).toEqual(['Alan', 'Grace']);
    expect((await list(test, '?limit=1')).map((entity) => dataOf(entity).firstName)).toEqual([
      'Alan',
    ]);

    const read = await test.provider('GET', providedContact(created.id));
    expect(await json<ProviderEntity>(read)).toEqual(created);

    const updated = await test.provider('PATCH', providedContact(created.id), {
      ownerId: ADA,
      body: { lastName: 'Murray Hopper', phones: [{ number: ' +1 555 0100 ', type: 'work' }] },
    });
    expect(updated.status).toBe(200);
    // Only what is sent changes.
    expect(dataOf(await json<ProviderEntity>(updated))).toMatchObject({
      firstName: 'Grace',
      lastName: 'Murray Hopper',
      fullName: 'Grace Murray Hopper',
      company: 'US Navy',
      phones: [{ number: '+1 555 0100', type: 'work', label: null }],
    });

    // Deleted: the core is told it is gone (410), so that its shares go too.
    const deleted = await test.provider('DELETE', providedContact(created.id));
    expect(deleted.status).toBe(204);
    expect((await test.provider('GET', providedContact(created.id))).status).toBe(410);
    expect(test.activities.at(-1)).toMatchObject({
      action: 'contacts:contact-deleted',
      accountId: ADA,
      details: { contactId: created.id },
    });
  });

  it('keeps the favourite of each reader, on what it may only view too', async () => {
    const test = createContactsTest();
    const contact = await create(test, GRACE_HOPPER);
    const asGrace = { ownerId: ADA, actorId: GRACE, within: within(contact.id) };
    const reportedBefore = (await test.core.changes()).length;

    const starred = await test.provider(
      'POST',
      providedOperation(contact.id, CONTACT_OPERATIONS.star),
      { ...asGrace, permission: `${CONTACT_TYPE_ID}:read`, body: { favorite: true } },
    );
    expect(starred.status).toBe(204);
    const favorite = async (call: Parameters<ContactsTest['provider']>[2]) =>
      dataOf(await json<ProviderEntity>(test.provider('GET', providedContact(contact.id), call)))
        .favorite;
    expect(await favorite(asGrace)).toBe(true);
    expect(await favorite({ ownerId: ADA })).toBe(false);
    await vi.waitFor(async () =>
      expect((await test.core.changes()).slice(reportedBefore)).toContainEqual(
        expect.objectContaining({ id: contact.id, change: 'updated' }),
      ),
    );

    await test.provider('POST', providedOperation(contact.id, CONTACT_OPERATIONS.star), {
      ...asGrace,
      permission: `${CONTACT_TYPE_ID}:read`,
      body: { favorite: false },
    });
    expect(await favorite(asGrace)).toBe(false);
  });

  it('hides a trashed contact until it is restored, with what it had', async () => {
    const test = createContactsTest();
    const ada = test.signIn(ADA);
    const contact = await create(test, GRACE_HOPPER);
    const form = new FormData();
    form.set('file', await createTestImage({ width: 32, height: 32 }));
    await test.provider('PUT', providedOperation(contact.id, CONTACT_OPERATIONS.photo), {
      ownerId: ADA,
      body: form,
    });
    const member = { providerId: 'contacts', ownerId: ADA, contactId: contact.id };
    const label = await json<Label>(
      test.send(ada, 'POST', CONTACTS_API_PATHS.labels, { name: 'Work', color: 'blue' }),
    );
    await test.send(ada, 'PUT', CONTACTS_API_PATHS.memberLabels, { member, labelIds: [label.id] });
    const operation = (name: string) =>
      test.provider('POST', providedOperation(contact.id, name), { ownerId: ADA });

    expect((await operation(CONTACT_OPERATIONS.trash)).status).toBe(204);
    expect(await list(test)).toEqual([]);
    expect(await list(test, '?search=grace')).toEqual([]);
    // 409, never a 404: the core would drop its shares.
    expect((await test.provider('GET', providedContact(contact.id))).status).toBe(409);
    const change = await test.provider('PATCH', providedContact(contact.id), {
      ownerId: ADA,
      body: { nickname: 'Gone' },
    });
    expect(change.status).toBe(409);
    expect((await operation(CONTACT_OPERATIONS.trash)).status).toBe(409);
    expect(test.storage.deleted).toEqual([]);

    expect((await operation(CONTACT_OPERATIONS.restore)).status).toBe(204);
    const [restored] = await list(test);
    expect(restored && dataOf(restored).avatar.kind).toBe('file');
    const { labels } = await json<LabelList>(test.send(ada, 'GET', CONTACTS_API_PATHS.labels));
    expect(labels[0]?.members).toEqual([member]);

    // Deleted for good: its labels and its photo go with it.
    await test.provider('DELETE', providedContact(contact.id));
    const after = await json<LabelList>(test.send(ada, 'GET', CONTACTS_API_PATHS.labels));
    expect(after.labels[0]?.members).toEqual([]);
    expect(test.storage.deleted).toHaveLength(1);
  });

  it('answers for the token’s owner only', async () => {
    const test = createContactsTest();
    const ada = await create(test, GRACE_HOPPER);

    expect(await list(test, '', GRACE)).toEqual([]);
    for (const method of ['GET', 'PATCH', 'DELETE']) {
      const response = await test.provider(method, providedContact(ada.id), {
        ownerId: GRACE,
        body: method === 'PATCH' ? ALAN_TURING : undefined,
      });
      expect(response.status).toBe(410);
    }
    expect(await list(test)).toHaveLength(1);
  });

  it('stays within a shared contact, and records who acted', async () => {
    const test = createContactsTest();
    const shared = await create(test, GRACE_HOPPER);
    const other = await create(test, ALAN_TURING);
    const asGrace = { ownerId: ADA, actorId: GRACE, within: within(shared.id) };

    const listed = await test.provider('GET', PROVIDED_CONTACTS, asGrace);
    expect((await json<ProviderEntityList>(listed)).entities.map((entity) => entity.id)).toEqual([
      shared.id,
    ]);
    expect((await test.provider('GET', providedContact(shared.id), asGrace)).status).toBe(200);
    expect((await test.provider('GET', providedContact(other.id), asGrace)).status).toBe(404);
    // A share reaches inside what it shares: never a new contact at the top.
    const creation = await test.provider('POST', PROVIDED_CONTACTS, {
      ...asGrace,
      body: ALAN_TURING,
    });
    expect(creation.status).toBe(404);

    const deletion = await test.provider('DELETE', providedContact(shared.id), asGrace);
    expect(deletion.status).toBe(204);
    expect(test.activities.at(-1)).toMatchObject({
      action: 'contacts:contact-deleted',
      accountId: GRACE,
    });
  });

  it('records the acting account and app as the creators', async () => {
    const test = createContactsTest();
    const response = await test.provider('POST', PROVIDED_CONTACTS, {
      ownerId: ADA,
      actorId: GRACE,
      appId: 'contacts',
      body: GRACE_HOPPER,
    });
    expect(dataOf(await json<ProviderEntity>(response)).createdBy).toEqual({
      accountId: GRACE,
      appId: 'contacts',
    });
  });

  it('refuses what the type does not allow', async () => {
    const test = createContactsTest();
    const contact = await create(test, GRACE_HOPPER);

    const invalid = await test.provider('POST', PROVIDED_CONTACTS, {
      ownerId: ADA,
      body: { firstName: ' ', emails: [{ address: 'not an email', type: 'home' }] },
    });
    expect(invalid.status).toBe(400);
    const notJson = await test.app.request(PROVIDED_CONTACTS, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${await test.core.providerToken({
          ownerId: ADA,
          permission: `${CONTACT_TYPE_ID}:write`,
        })}`,
        'content-type': 'application/json',
      },
      body: '{',
    });
    expect(notJson.status).toBe(400);
    const update = await test.provider('PATCH', providedContact(contact.id), {
      ownerId: ADA,
      body: { firstName: 'x'.repeat(101) },
    });
    expect(update.status).toBe(400);
    expect(
      (await test.provider('GET', `${PROVIDED_CONTACTS}?search=${'x'.repeat(101)}`)).status,
    ).toBe(400);
  });

  it('needs a core token with the operation’s permission', async () => {
    const test = createContactsTest();
    expect((await test.app.request(PROVIDED_CONTACTS)).status).toBe(401);
    const readOnly = await test.provider('POST', PROVIDED_CONTACTS, {
      ownerId: ADA,
      permission: `${CONTACT_TYPE_ID}:read`,
      body: GRACE_HOPPER,
    });
    expect(readOnly.status).toBe(403);
  });
});

describe('live updates', () => {
  it('reports each write, pictures included, to the core', async () => {
    const test = createContactsTest();
    /** What `write` reported, once it reached the core. */
    async function reportedBy(write: () => Promise<Response>) {
      const before = (await test.core.changes()).length;
      expect((await write()).ok).toBe(true);
      return (await test.core.changes()).slice(before);
    }
    let contactId = '';
    const change = (kind: string) => [
      {
        kind: 'entity',
        type: CONTACT_TYPE_ID,
        ownerId: ADA,
        id: contactId,
        change: kind,
        ancestors: [],
      },
    ];

    const created = await reportedBy(async () => {
      const response = await test.provider('POST', PROVIDED_CONTACTS, {
        ownerId: ADA,
        body: GRACE_HOPPER,
      });
      contactId = (await json<ProviderEntity>(response.clone())).id;
      return response;
    });
    expect(created).toEqual(change('created'));

    const form = new FormData();
    form.set('file', await createTestImage({ width: 32, height: 32 }));
    const writes = [
      () =>
        test.provider('PATCH', providedContact(contactId), {
          ownerId: ADA,
          body: { ...GRACE_HOPPER, nickname: 'Amazing Grace' },
        }),
      () =>
        test.provider('PUT', providedOperation(contactId, CONTACT_OPERATIONS.photo), {
          ownerId: ADA,
          body: form,
        }),
      () =>
        test.provider('POST', providedOperation(contactId, CONTACT_OPERATIONS.avatar), {
          ownerId: ADA,
          body: { seed: randomUUID() },
        }),
    ];
    for (const write of writes) expect(await reportedBy(write)).toEqual(change('updated'));

    expect(await reportedBy(() => test.provider('DELETE', providedContact(contactId)))).toEqual(
      change('deleted'),
    );
  });
});

describe('contact pictures', () => {
  async function uploadPhoto(test: ContactsTest, contactId: string, file: Blob) {
    const form = new FormData();
    form.set('file', file);
    return test.provider('PUT', providedOperation(contactId, CONTACT_OPERATIONS.photo), {
      ownerId: ADA,
      body: form,
    });
  }

  async function avatarOf(test: ContactsTest, contactId: string) {
    return dataOf(await json<ProviderEntity>(test.provider('GET', providedContact(contactId))))
      .avatar;
  }

  it('stores a photo, normalised, and drops it for a generated face', async () => {
    const test = createContactsTest();
    const contact = await create(test, GRACE_HOPPER);

    const uploaded = await uploadPhoto(
      test,
      contact.id,
      await createTestImage({ width: 1200, height: 800 }),
    );
    expect(uploaded.status).toBe(204);
    expect(test.storage.uploads[0]?.type).toBe('image/webp');
    const photo = await avatarOf(test, contact.id);
    expect(photo).toMatchObject({ kind: 'file' });
    if (photo.kind !== 'file') throw new Error('Expected a photo.');

    // A second photo replaces the first, which is deleted.
    await uploadPhoto(test, contact.id, await createTestImage({ width: 64, height: 64 }));
    expect(test.storage.deleted).toEqual([photo.fileId]);

    const seed = randomUUID();
    const regenerated = await test.provider(
      'POST',
      providedOperation(contact.id, CONTACT_OPERATIONS.avatar),
      { ownerId: ADA, body: { seed } },
    );
    expect(regenerated.status).toBe(204);
    expect(await avatarOf(test, contact.id)).toEqual({ kind: 'generated', seed });
    expect(test.storage.deleted).toHaveLength(2);
  });

  it('drops the photo of a deleted contact', async () => {
    const test = createContactsTest();
    const contact = await create(test, GRACE_HOPPER);
    await uploadPhoto(test, contact.id, await createTestImage({ width: 64, height: 64 }));
    const photo = await avatarOf(test, contact.id);
    if (photo.kind !== 'file') throw new Error('Expected a photo.');

    const deleted = await test.provider('DELETE', providedContact(contact.id));
    expect(deleted.status).toBe(204);
    expect(test.storage.deleted).toEqual([photo.fileId]);
  });

  it('refuses what is not a picture, and other owners’ contacts', async () => {
    const test = createContactsTest();
    const contact = await create(test, GRACE_HOPPER);

    const text = await uploadPhoto(
      test,
      contact.id,
      new File(['hi'], 'a.txt', { type: 'text/plain' }),
    );
    expect(text.status).toBe(415);
    const noFile = await test.provider(
      'PUT',
      providedOperation(contact.id, CONTACT_OPERATIONS.photo),
      {
        ownerId: ADA,
        body: new FormData(),
      },
    );
    expect(noFile.status).toBe(400);
    const badSeed = await test.provider(
      'POST',
      providedOperation(contact.id, CONTACT_OPERATIONS.avatar),
      { ownerId: ADA, body: { seed: 'not-a-uuid' } },
    );
    expect(badSeed.status).toBe(400);
    const wrongMethod = await test.provider(
      'GET',
      providedOperation(contact.id, CONTACT_OPERATIONS.avatar),
      { ownerId: ADA, permission: `${CONTACT_TYPE_ID}:write` },
    );
    expect(wrongMethod.status).toBe(405);
    const strangers = await test.provider(
      'POST',
      providedOperation(contact.id, CONTACT_OPERATIONS.avatar),
      { ownerId: GRACE, body: { seed: randomUUID() } },
    );
    expect(strangers.status).toBe(410);
    expect(test.storage.uploads).toEqual([]);
  });
});
