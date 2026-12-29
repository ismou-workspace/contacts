import { useAppSession, useEntityAbility, useHasPermission } from '@ismou-workspace/app-react';
import { CONTACT_OPERATIONS, CONTACT_TYPE_ID } from '@ismou-workspace/contacts-contracts';
import {
  type ProviderSummary,
  READ_PERMISSION,
  SHARE_PERMISSION,
  typePermission,
} from '@ismou-workspace/contracts';
import { useCallback } from 'react';
import type { ContactEntity } from './contact-entity';
import { useContactDefinition } from './use-contacts';

export interface ContactAbilities {
  /** Reached through someone's share. */
  received: boolean;
  edit: boolean;
  star: boolean;
  /** Its photo and face change. */
  photo: boolean;
  /** `trash` where the provider has one, else `delete`. */
  remove: 'trash' | 'delete' | 'leave' | null;
  /** The account may share it, or see who has it. */
  share: boolean;
}

/** What can be offered on a contact: what its provider does and the account may. */
export function useContactAbilities() {
  const can = useEntityAbility();
  const definition = useContactDefinition();
  const session = useAppSession();
  const mayShare = useHasPermission(typePermission(CONTACT_TYPE_ID, SHARE_PERMISSION));
  return useCallback(
    (contact: ContactEntity, provider: ProviderSummary | undefined): ContactAbilities => {
      const does = (operation: string) => can(contact, definition, provider, operation);
      const received = contact.access.via !== null && contact.ownerId !== session.account.id;
      return {
        received,
        edit: does('update'),
        // A favourite is the reader's own, kept by Ismou: a provider does not decide it.
        star:
          contact.access.permissions.includes(READ_PERMISSION) &&
          session.permissions.includes(typePermission(CONTACT_TYPE_ID, READ_PERMISSION)),
        photo: does(CONTACT_OPERATIONS.photo) && does(CONTACT_OPERATIONS.avatar),
        remove: received
          ? 'leave'
          : does(CONTACT_OPERATIONS.trash)
            ? 'trash'
            : does('delete')
              ? 'delete'
              : null,
        share: received || (mayShare && contact.access.permissions.includes(SHARE_PERMISSION)),
      };
    },
    [can, definition, session.account.id, mayShare],
  );
}
