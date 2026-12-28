import { CONTACT_PAGE_PATH } from '@ismou-workspace/contacts-contracts/api';
import { fillPath } from '@ismou-workspace/contracts';
import type { ContactEntity } from './features/contacts/contact-entity';

/** Pages of the contact web client. */
export const CONTACT_WEB_PATHS = {
  home: '/',
  favourites: '/favourites',
  all: '/all',
  labels: '/labels',
  label: '/labels/:labelId',
  contact: CONTACT_PAGE_PATH,
  /** The New contact dialog over All, filled from the address. */
  new: '/new',
  /** The Duplicates dialog over All. */
  duplicates: '/duplicates',
} as const;

/** Query parameters of All and of a label, so a refresh restores the screen. */
export const CONTACT_WEB_PARAMS = {
  search: 'q',
  /** `recent`, `shared` or `unlabelled`. */
  show: 'show',
  /** `recent` or `company`; by name (the account's preference) without it. */
  sort: 'sort',
} as const;

export function personPath(contact: Pick<ContactEntity, 'providerId' | 'ownerId' | 'id'>) {
  return fillPath(CONTACT_PAGE_PATH, {
    providerId: contact.providerId,
    ownerId: contact.ownerId,
    contactId: contact.id,
  });
}

export const labelPath = (labelId: string) => fillPath(CONTACT_WEB_PATHS.label, { labelId });
