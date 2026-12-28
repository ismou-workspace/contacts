import { calendarType, eventType } from '@ismou-workspace/calendar-contracts';
import { contactType } from '@ismou-workspace/contacts-contracts';
import {
  APP_PROTOCOL_PATHS,
  AppManifestDeclarationSchema,
  manifestProblems,
} from '@ismou-workspace/contracts';
import { driveItemType } from '@ismou-workspace/drive-contracts';
import { emailType, mailboxType } from '@ismou-workspace/mail-contracts';
import { describe, expect, it } from 'vitest';
import { contactsManifest } from '../src/contacts.manifest';
import { createContactsTest, PUBLIC_URL } from './support/contacts-test-app';

describe('contacts app', () => {
  it('has a manifest the core accepts, with a tint and the right to share', () => {
    const manifest = AppManifestDeclarationSchema.parse(contactsManifest);
    expect(manifestProblems({ ...manifest, provides: {} })).toEqual([]);
    expect(manifest.tint).toBe('mint');
    expect(manifest.permissions).toContain('contacts.contact:share');
  });

  it('serves its manifest: it provides contacts with their pictures, and signs with its own key', async () => {
    const { app } = createContactsTest();
    const response = await app.request(APP_PROTOCOL_PATHS.manifest);
    expect(await response.json()).toEqual({
      ...contactsManifest,
      types: [contactType, calendarType, eventType, mailboxType, emailType, driveItemType],
      url: PUBLIC_URL,
      accountData: ['usage', 'export', 'trash'],
      provides: {
        'contacts.contact': {
          operations: [
            'list',
            'read',
            'create',
            'update',
            'delete',
            'photo',
            'avatar',
            'star',
            'trash',
            'restore',
          ],
          tools: ['add', 'change', 'favorite', 'remove', 'restore'],
        },
      },
      jwks: { keys: [expect.objectContaining({ kty: 'EC', alg: 'ES256' })] },
    });
  });
});
