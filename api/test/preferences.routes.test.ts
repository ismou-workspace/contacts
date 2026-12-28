import { CONTACTS_API_PATHS } from '@ismou-workspace/contacts-contracts/api';
import { describe, expect, it } from 'vitest';
import { ADA, createContactsTest, json } from './support/contacts-test-app';

describe('preferences', () => {
  it('answers the defaults, and needs a session reading contacts', async () => {
    const test = createContactsTest();
    expect((await test.app.request(CONTACTS_API_PATHS.preferences)).status).toBe(401);
    expect(await json(test.send(test.signIn(ADA), 'GET', CONTACTS_API_PATHS.preferences))).toEqual({
      sortBy: 'first-name',
      photosInLists: true,
    });
  });
});
