import type { Contact } from '@ismou-workspace/contacts-contracts';
import type { LabelMember } from '@ismou-workspace/contacts-contracts/api';
import type { Entity } from '@ismou-workspace/contracts';

/** A contact of any provider, as the core lists it: its envelope around its data. */
export type ContactEntity = Entity<Contact>;

/** Names one contact among every provider's: what the URL and the labels hold. */
export interface ContactRef {
  providerId: string;
  ownerId: string;
  contactId: string;
}

/** A contact as a label holds it. */
export function memberOf({
  providerId,
  ownerId,
  id,
}: Pick<ContactEntity, 'providerId' | 'ownerId' | 'id'>): LabelMember {
  return { providerId, ownerId, contactId: id };
}

/** Whether the entity is the one `ref` names. */
export function isContact(
  entity: Pick<ContactEntity, 'providerId' | 'ownerId' | 'id'>,
  ref: ContactRef | LabelMember | undefined,
): boolean {
  return (
    ref !== undefined &&
    entity.providerId === ref.providerId &&
    entity.ownerId === ref.ownerId &&
    entity.id === ref.contactId
  );
}
