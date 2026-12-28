import type { PageEntity } from '@ismou-workspace/app-react';
import { contactDisplayName } from '../contacts/contact-display-name';
import type { ContactEntity } from '../contacts/contact-entity';

/** A contact as the bar is told of it. */
export function pageEntity(contact: ContactEntity, selected: boolean): PageEntity {
  return {
    type: contact.type,
    providerId: contact.providerId,
    ownerId: contact.ownerId,
    id: contact.id,
    via: contact.access.via,
    title: contactDisplayName(contact.data),
    selected,
  };
}
