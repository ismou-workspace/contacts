import { contactType } from '@ismou-workspace/contacts-contracts';
import { APP_PROTOCOL_PATHS } from '@ismou-workspace/contracts';
import { describe, expect, it } from 'vitest';
import { contactsManifest } from '../src/contacts.manifest';
import { createContactsTest, PUBLIC_URL } from './support/contacts-test-app';

describe('contacts app', () => {
  it('serves its manifest: it provides contacts with their pictures, and signs with its own key', async () => {
    const { app } = createContactsTest();
    const response = await app.request(APP_PROTOCOL_PATHS.manifest);
    expect(await response.json()).toEqual({
      ...contactsManifest,
      types: [contactType],
      url: PUBLIC_URL,
      provides: {
        'contacts.contact': {
          operations: ['list', 'read', 'create', 'update', 'delete', 'photo', 'avatar'],
        },
      },
      jwks: { keys: [expect.objectContaining({ kty: 'EC', alg: 'ES256' })] },
    });
  });
});
