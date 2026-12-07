import { useEntityAbility, useHasPermission } from '@ismou-workspace/app-react';
import {
  CONTACT_OPERATIONS,
  CONTACT_TYPE_ID,
  contactType,
} from '@ismou-workspace/contacts-contracts';
import { isOwnProvider, type ProviderSummary, typePermission } from '@ismou-workspace/contracts';
import { useCallback } from 'react';
import type { ContactEntity } from './contact-entity';
import { useAllContacts } from './use-contacts';

/** An operation of the contact type: the standard ones, or its pictures. */
export type ContactOperation =
  | 'update'
  | 'delete'
  | (typeof CONTACT_OPERATIONS)[keyof typeof CONTACT_OPERATIONS];

/**
 * What can be offered on a contact: its provider implements the operation, the account holds
 * its permission on the contact, and this app received that permission.
 */
export function useContactAbility() {
  const ability = useEntityAbility();
  return useCallback(
    (contact: ContactEntity, provider: ProviderSummary | undefined, operation: ContactOperation) =>
      ability(contact, contactType, provider, operation),
    [ability],
  );
}

/** Whether a contact's picture can be changed: its provider takes photos and draws faces. */
export function useCanChangePicture() {
  const can = useContactAbility();
  return useCallback(
    (contact: ContactEntity, provider: ProviderSummary | undefined) =>
      can(contact, provider, CONTACT_OPERATIONS.photo) &&
      can(contact, provider, CONTACT_OPERATIONS.avatar),
    [can],
  );
}

/**
 * The providers new contacts can go to, in the order the core gives them: those storing the
 * account's own contacts and offering them now (`isOwnProvider`), reachable and creating. None while the app may not write contacts.
 */
export function useCreatableProviders(): ProviderSummary[] {
  const canWrite = useHasPermission(typePermission(CONTACT_TYPE_ID, 'write'));
  const providers = useAllContacts().data?.providers;
  if (!canWrite || !providers) return [];
  return providers.filter(
    (provider) =>
      isOwnProvider(provider) && provider.available && provider.operations.includes('create'),
  );
}
