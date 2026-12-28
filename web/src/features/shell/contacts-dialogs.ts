import type { EntitySource } from '@ismou-workspace/app-react';
import type { Label } from '@ismou-workspace/contacts-contracts/api';
import { createContext, useContext } from 'react';
import type { ContactEntity } from '../contacts/contact-entity';

/** What the New contact dialog opens with, as an address gives it. */
export interface NewContactPrefill {
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
}

/** The dialogs every page opens, drawn once by the shell. */
export interface ContactsDialogs {
  newContact: (prefill?: NewContactPrefill, onClose?: () => void) => void;
  editContact: (contact: ContactEntity) => void;
  /** A new label when none is given, with these contacts in it. */
  editLabel: (label?: Label, contacts?: readonly ContactEntity[]) => void;
  share: (contact: ContactEntity) => void;
  photo: (contact: ContactEntity) => void;
  move: (contacts: readonly ContactEntity[], to: EntitySource) => void;
  /** Leaving a shared contact asks first: only its owner can give it back. */
  leave: (contact: ContactEntity) => void;
  duplicates: (onClose?: () => void) => void;
  /** Picks a `.vcf` or `.csv` file to import. */
  importContacts: () => void;
}

export const ContactsDialogsContext = createContext<ContactsDialogs | null>(null);

export function useContactsDialogs(): ContactsDialogs {
  const dialogs = useContext(ContactsDialogsContext);
  if (!dialogs) throw new Error('Outside the contacts shell.');
  return dialogs;
}
