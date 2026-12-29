import { CONTACT_TYPE_ID } from '@ismou-workspace/contacts-contracts';
import {
  CONTACTS_API_PATHS,
  CONTACTS_TOPICS,
  type Label,
  type LabelList,
} from '@ismou-workspace/contacts-contracts/api';
import { fillPath } from '@ismou-workspace/contracts';
import { describe, expect, it } from 'vitest';
import {
  ADA,
  type ContactsTest,
  createContactsTest,
  GRACE,
  json,
} from './support/contacts-test-app';

const GOOGLE_CONTACT = { providerId: 'google', ownerId: ADA, contactId: 'c1234' };
const OWN_CONTACT = {
  providerId: 'contacts',
  ownerId: ADA,
  contactId: '4e5f6a7b-8c9d-4e0f-a1b2-c3d4e5f6a7b8',
};

const labelPath = (labelId: string) => fillPath(CONTACTS_API_PATHS.label, { labelId });

async function createLabel(test: ContactsTest, headers: Record<string, string>, name: string) {
  const response = await test.send(headers, 'POST', CONTACTS_API_PATHS.labels, {
    name,
    color: 'mint',
  });
  expect(response.status).toBe(201);
  return json<Label>(response);
}

const labelsOf = async (test: ContactsTest, headers: Record<string, string>) =>
  (await json<LabelList>(test.send(headers, 'GET', CONTACTS_API_PATHS.labels))).labels;

describe('labels', () => {
  it('refuses a name already used, case and accents aside, but not a label’s own', async () => {
    const test = createContactsTest();
    const ada = test.signIn(ADA);
    const create = (headers: Record<string, string>, name: string) =>
      test.send(headers, 'POST', CONTACTS_API_PATHS.labels, { name, color: 'blue' });
    const team = await json<Label>(create(ada, 'Équipe'));
    const work = await json<Label>(create(ada, 'Work'));

    const taken = await create(ada, 'equipe');
    expect(taken.status).toBe(409);
    expect(await taken.json()).toEqual({ error: { message: 'This name is already in use.' } });
    expect(
      (await test.send(ada, 'PATCH', labelPath(work.id), { name: 'ÉQUIPE', color: 'blue' })).status,
    ).toBe(409);
    expect(
      (await test.send(ada, 'PATCH', labelPath(team.id), { name: 'equipe', color: 'mint' })).status,
    ).toBe(200);
    // Names are each account's own.
    expect((await create(test.signIn(GRACE), 'Work')).status).toBe(201);
  });

  it('creates, lists, changes and deletes the account’s labels', async () => {
    const test = createContactsTest();
    const ada = test.signIn(ADA);

    const work = await createLabel(test, ada, ' Work ');
    expect(work).toMatchObject({ name: 'Work', color: 'mint', members: [] });
    await createLabel(test, ada, 'family');
    // In the order they were created, not alphabetically.
    expect((await labelsOf(test, ada)).map((label) => label.name)).toEqual(['Work', 'family']);

    const renamed = await test.send(ada, 'PATCH', labelPath(work.id), {
      name: 'Clients',
      color: 'coral',
    });
    expect(await json<Label>(renamed)).toMatchObject({
      id: work.id,
      name: 'Clients',
      color: 'coral',
    });
    const invalid = await test.send(ada, 'PATCH', labelPath(work.id), { name: '', color: 'pink' });
    expect(invalid.status).toBe(400);

    expect((await test.send(ada, 'DELETE', labelPath(work.id))).status).toBe(204);
    expect((await labelsOf(test, ada)).map((label) => label.name)).toEqual(['family']);
  });

  it('keeps each account’s labels to itself', async () => {
    const test = createContactsTest();
    const ada = test.signIn(ADA);
    const grace = test.signIn(GRACE);
    const work = await createLabel(test, ada, 'Work');

    expect(await labelsOf(test, grace)).toEqual([]);
    expect(
      (await test.send(grace, 'PATCH', labelPath(work.id), { name: 'Mine', color: 'coral' }))
        .status,
    ).toBe(404);
    expect((await test.send(grace, 'DELETE', labelPath(work.id))).status).toBe(404);
    const membership = await test.send(grace, 'PUT', CONTACTS_API_PATHS.memberLabels, {
      member: GOOGLE_CONTACT,
      labelIds: [work.id],
    });
    expect(membership.status).toBe(404);
    expect((await labelsOf(test, ada))[0]?.members).toEqual([]);
  });

  it('sets the labels of a contact of any provider', async () => {
    const test = createContactsTest();
    const ada = test.signIn(ADA);
    const work = await createLabel(test, ada, 'Work');
    const friends = await createLabel(test, ada, 'Friends');

    const set = await test.send(ada, 'PUT', CONTACTS_API_PATHS.memberLabels, {
      member: GOOGLE_CONTACT,
      labelIds: [work.id, friends.id, work.id],
    });
    expect(set.status).toBe(200);
    const labels = (await json<LabelList>(set)).labels;
    expect(labels.map((label) => label.members)).toEqual([[GOOGLE_CONTACT], [GOOGLE_CONTACT]]);

    await test.send(ada, 'PUT', CONTACTS_API_PATHS.memberLabels, {
      member: GOOGLE_CONTACT,
      labelIds: [friends.id],
    });
    expect((await labelsOf(test, ada)).map((label) => [label.name, label.members.length])).toEqual([
      ['Work', 0],
      ['Friends', 1],
    ]);
  });

  it('sets no label at all when one of them is not the account’s', async () => {
    const test = createContactsTest();
    const ada = test.signIn(ADA);
    const work = await createLabel(test, ada, 'Work');
    const friends = await createLabel(test, ada, 'Friends');
    await test.send(ada, 'PUT', CONTACTS_API_PATHS.memberLabels, {
      member: GOOGLE_CONTACT,
      labelIds: [work.id],
    });

    const refused = await test.send(ada, 'PUT', CONTACTS_API_PATHS.memberLabels, {
      member: GOOGLE_CONTACT,
      labelIds: [friends.id, '8c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f'],
    });

    expect(refused.status).toBe(404);
    expect((await labelsOf(test, ada)).map((label) => [label.name, label.members.length])).toEqual([
      ['Work', 1],
      ['Friends', 0],
    ]);
  });

  it('keeps a contact’s other labels when one is deleted', async () => {
    const test = createContactsTest();
    const ada = test.signIn(ADA);
    const work = await createLabel(test, ada, 'Work');
    const friends = await createLabel(test, ada, 'Friends');
    await test.send(ada, 'PUT', CONTACTS_API_PATHS.memberLabels, {
      member: GOOGLE_CONTACT,
      labelIds: [work.id, friends.id],
    });

    await test.send(ada, 'DELETE', labelPath(work.id));

    expect((await labelsOf(test, ada)).map((label) => [label.name, label.members])).toEqual([
      ['Friends', [GOOGLE_CONTACT]],
    ]);
  });

  it('follows a contact moved to another provider, and drops a deleted one', async () => {
    const test = createContactsTest();
    const ada = test.signIn(ADA);
    const work = await createLabel(test, ada, 'Work');
    await test.send(ada, 'PUT', CONTACTS_API_PATHS.memberLabels, {
      member: GOOGLE_CONTACT,
      labelIds: [work.id],
    });

    const moved = await test.send(ada, 'POST', CONTACTS_API_PATHS.memberMove, {
      from: GOOGLE_CONTACT,
      to: OWN_CONTACT,
    });
    expect(moved.status).toBe(204);
    expect((await labelsOf(test, ada))[0]?.members).toEqual([OWN_CONTACT]);

    await test.send(ada, 'POST', CONTACTS_API_PATHS.memberMove, { from: OWN_CONTACT, to: null });
    expect((await labelsOf(test, ada))[0]?.members).toEqual([]);
  });

  it('tells the account’s pages each change of its labels', async () => {
    const test = createContactsTest();
    const ada = test.signIn(ADA);
    const reported = async () => (await test.core.changes()).length;
    const labelsChanged = { kind: 'topic', accountId: ADA, topic: CONTACTS_TOPICS.labels };

    const work = await createLabel(test, ada, 'Work');
    const writes = [
      () => test.send(ada, 'PATCH', labelPath(work.id), { name: 'Clients', color: 'coral' }),
      () =>
        test.send(ada, 'PUT', CONTACTS_API_PATHS.memberLabels, {
          member: GOOGLE_CONTACT,
          labelIds: [work.id],
        }),
      () =>
        test.send(ada, 'POST', CONTACTS_API_PATHS.memberMove, {
          from: GOOGLE_CONTACT,
          to: OWN_CONTACT,
        }),
      () => test.send(ada, 'DELETE', labelPath(work.id)),
    ];
    expect(await test.core.changes()).toEqual([labelsChanged]);
    for (const write of writes) {
      const before = await reported();
      expect((await write()).ok).toBe(true);
      expect((await test.core.changes()).slice(before)).toEqual([labelsChanged]);
    }

    // Reading or failing changes nothing.
    const before = await reported();
    await labelsOf(test, ada);
    await test.send(ada, 'DELETE', labelPath(work.id));
    expect(await reported()).toBe(before);
  });

  it('needs a session reading contacts', async () => {
    const test = createContactsTest();
    expect((await test.app.request(CONTACTS_API_PATHS.labels)).status).toBe(401);
    const profileOnly = test.signIn(ADA, ['account:read']);
    expect((await test.send(profileOnly, 'GET', CONTACTS_API_PATHS.labels)).status).toBe(403);
    const reader = test.signIn(GRACE, [`${CONTACT_TYPE_ID}:read`]);
    expect(
      (await test.send(reader, 'POST', CONTACTS_API_PATHS.labels, { name: 'A', color: 'blue' }))
        .status,
    ).toBe(201);
  });
});
