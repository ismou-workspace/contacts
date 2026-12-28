import { CONTACT_PAGE_PATH } from '@ismou-workspace/contacts-contracts/api';
import { appEndpoint, fillPath, type ProviderEntity } from '@ismou-workspace/contracts';
import type { ContactRecord } from './contact.repository';

export interface ContactEnvelopeOptions {
  /** The contacts app's manifest id: its contacts' provider. */
  appId: string;
  /** The contacts app's public origin: each contact's page is there. */
  appUrl: string;
  favoritesOf: (accountId: string) => ReadonlySet<string>;
}

/** Contacts as the provider answers them to one reader, whose favourites they carry. */
export function createContactEnvelope({ appId, appUrl, favoritesOf }: ContactEnvelopeOptions) {
  const envelope = (contact: ContactRecord, favorite: boolean): ProviderEntity => ({
    id: contact.id,
    parentId: null,
    url: appEndpoint(
      appUrl,
      fillPath(CONTACT_PAGE_PATH, {
        providerId: appId,
        ownerId: contact.ownerId,
        contactId: contact.id,
      }),
    ),
    createdAt: contact.createdAt,
    updatedAt: contact.updatedAt,
    data: { ...contact.data, favorite },
  });

  return {
    one: (readerId: string, contact: ContactRecord) =>
      envelope(contact, favoritesOf(readerId).has(contact.id)),

    many(readerId: string, contacts: readonly ContactRecord[]): ProviderEntity[] {
      const favorites = favoritesOf(readerId);
      return contacts.map((contact) => envelope(contact, favorites.has(contact.id)));
    },
  };
}

export type ContactEnvelope = ReturnType<typeof createContactEnvelope>;
