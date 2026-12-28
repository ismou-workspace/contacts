import { CONTACT_OPERATIONS, type Contact } from '@ismou-workspace/contacts-contracts';
import {
  CONTACTS_API_PATHS,
  CONTACTS_TOPICS,
  type LabelList,
} from '@ismou-workspace/contacts-contracts/api';
import {
  APP_PROTOCOL_PATHS,
  fillPath,
  type ProviderEntity,
  type ProviderEntityList,
  SECURITY_EVENT_CONTENT_TYPE,
  SECURITY_EVENTS,
} from '@ismou-workspace/contracts';
import { createTestImage } from '@ismou-workspace/test-kit/images';
import { describe, expect, it } from 'vitest';
import { phoneSyncs } from '../src/database/schema';
import {
  ADA,
  createContactsTest,
  GRACE,
  json,
  PROVIDED_CONTACTS,
  providedOperation,
} from './support/contacts-test-app';

describe('account deletion', () => {
  it('drops the deleted account’s contacts, their photos and its labels', async () => {
    const test = createContactsTest();
    const ada = test.signIn(ADA);
    const grace = test.signIn(GRACE);
    const create = async (ownerId: string, firstName: string) =>
      json<ProviderEntity>(
        test.provider('POST', PROVIDED_CONTACTS, { ownerId, body: { firstName } }),
      );
    const adas = await create(ADA, 'Grace');
    const graces = await create(GRACE, 'Alan');
    const form = new FormData();
    form.set('file', await createTestImage({ width: 32, height: 32 }));
    await test.provider('PUT', providedOperation(adas.id, CONTACT_OPERATIONS.photo), {
      ownerId: ADA,
      body: form,
    });
    const photo = (
      await json<ProviderEntity>(test.provider('GET', `${PROVIDED_CONTACTS}/${adas.id}`))
    ).data as Contact;
    if (photo.avatar.kind !== 'file') throw new Error('Expected a photo.');

    await test.send(ada, 'PUT', fillPath(CONTACTS_API_PATHS.phoneSync, { deviceId: 'phone' }), {
      name: 'Pixel',
      state: 'on',
      count: null,
      lastSyncAt: null,
      nextAttemptAt: null,
    });

    // Ada keeps one of Grace's contacts as a favourite, and Grace one of Ada's.
    const star = (contactId: string, ownerId: string, actorId: string) =>
      test.provider('POST', providedOperation(contactId, CONTACT_OPERATIONS.star), {
        ownerId,
        actorId,
        permission: 'contacts.contact:read',
        body: { favorite: true },
      });
    await star(graces.id, GRACE, ADA);
    await star(graces.id, GRACE, GRACE);

    // Ada labels her contact; Grace labels both hers and one of Ada's.
    const adaLabel = await json<{ id: string }>(
      test.send(ada, 'POST', CONTACTS_API_PATHS.labels, { name: 'Work', color: 'blue' }),
    );
    await test.send(ada, 'PUT', CONTACTS_API_PATHS.memberLabels, {
      member: { providerId: 'contacts', ownerId: ADA, contactId: adas.id },
      labelIds: [adaLabel.id],
    });
    const graceLabel = await json<{ id: string }>(
      test.send(grace, 'POST', CONTACTS_API_PATHS.labels, { name: 'Team', color: 'coral' }),
    );
    const gracesMember = { providerId: 'contacts', ownerId: GRACE, contactId: graces.id };
    for (const member of [
      gracesMember,
      { providerId: 'contacts', ownerId: ADA, contactId: adas.id },
    ]) {
      await test.send(grace, 'PUT', CONTACTS_API_PATHS.memberLabels, {
        member,
        labelIds: [graceLabel.id],
      });
    }

    const reportedBefore = (await test.core.changes()).length;
    const notice = async () =>
      test.app.request(APP_PROTOCOL_PATHS.events, {
        method: 'POST',
        headers: { 'content-type': SECURITY_EVENT_CONTENT_TYPE },
        body: await test.core.securityEvent(SECURITY_EVENTS.accountDeleted, ADA),
      });
    // The core may announce it twice.
    expect((await notice()).status).toBe(202);
    expect((await notice()).status).toBe(202);

    const listOf = async (ownerId: string) =>
      (await json<ProviderEntityList>(test.provider('GET', PROVIDED_CONTACTS, { ownerId })))
        .entities;
    expect(await listOf(ADA)).toEqual([]);
    expect(test.database.select().from(phoneSyncs).all()).toEqual([]);
    expect((await listOf(GRACE)).map((entity) => entity.id)).toEqual([graces.id]);
    // Ada's favourites are gone, Grace's stays.
    const favoriteFor = async (actorId: string) =>
      (
        (
          await json<ProviderEntity>(
            test.provider('GET', `${PROVIDED_CONTACTS}/${graces.id}`, { ownerId: GRACE, actorId }),
          )
        ).data as Contact
      ).favorite;
    expect(await favoriteFor(ADA)).toBe(false);
    expect(await favoriteFor(GRACE)).toBe(true);
    expect(test.storage.deleted).toEqual([photo.avatar.fileId]);

    // Ada's session is gone; Grace's label keeps her own contact only.
    expect((await test.send(ada, 'GET', CONTACTS_API_PATHS.labels)).status).toBe(401);
    const graceLabels = (await json<LabelList>(test.send(grace, 'GET', CONTACTS_API_PATHS.labels)))
      .labels;
    expect(graceLabels.map((label) => label.members)).toEqual([[gracesMember]]);
    // Grace's pages hear that her labels changed.
    expect((await test.core.changes()).slice(reportedBefore)).toContainEqual({
      kind: 'topic',
      accountId: GRACE,
      topic: CONTACTS_TOPICS.labels,
    });
    const adaAgain = test.signIn(ADA);
    expect(
      (await json<LabelList>(test.send(adaAgain, 'GET', CONTACTS_API_PATHS.labels))).labels,
    ).toEqual([]);
  });
});
