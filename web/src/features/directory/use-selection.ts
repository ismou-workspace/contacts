import { entityKey, usePlatformShortcuts } from '@ismou-workspace/app-react';
import { useRowSelection } from '@ismou-workspace/ui';
import { useEffect, useMemo } from 'react';
import { useMessages } from '../../translations';
import type { ContactEntity } from '../contacts/contact-entity';
import { useContactAbilities } from '../contacts/use-contact-abilities';
import { useContactOperations } from '../contacts/use-contact-operations';
import { providerOf, useContacts } from '../contacts/use-contacts';
import { useContactsDialogs } from '../shell/contacts-dialogs';

const rows = () => [...document.querySelectorAll<HTMLElement>('[data-entry]')];
const focused = () => (document.activeElement as HTMLElement | null)?.dataset.entry;

/** The keys of a list: move, choose, edit, favourite, delete. */
export function useListSelection(contacts: readonly ContactEntity[]) {
  const t = useMessages();
  const keys = useMemo(() => contacts.map(entityKey), [contacts]);
  const selection = useRowSelection(keys);
  const { providers } = useContacts();
  const abilitiesOf = useContactAbilities();
  const operations = useContactOperations();
  const dialogs = useContactsDialogs();
  const chosen = contacts.filter((contact) => selection.selected.has(entityKey(contact)));

  // What is no longer listed is no longer chosen.
  const { selected, select } = selection;
  useEffect(() => {
    const listed = [...selected].filter((key) => keys.includes(key));
    if (listed.length !== selected.size) select(listed);
  }, [keys, selected, select]);

  /** The chosen rows, or else the one the keyboard is on. */
  const acted = () => {
    if (chosen.length > 0) return chosen;
    const key = focused();
    return contacts.filter((contact) => entityKey(contact) === key);
  };
  const step = (by: number) => {
    const all = rows();
    const at = all.findIndex((row) => row.dataset.entry === focused());
    all[at < 0 ? 0 : Math.min(all.length - 1, Math.max(0, at + by))]?.focus();
  };

  usePlatformShortcuts(
    [
      { keys: 'J', label: t.common.next, run: () => step(1) },
      { keys: 'K', label: t.common.previous, run: () => step(-1) },
      { keys: 'Enter', label: t.common.open },
      { keys: 'X', label: t.common.select(t.frame.group) },
      {
        keys: 'E',
        label: t.actions.edit,
        run: () => {
          const [one] = acted();
          if (one && abilitiesOf(one, providerOf(providers, one)).edit) dialogs.editContact(one);
        },
      },
      {
        keys: 'S',
        label: t.actions.favourite,
        run: () => {
          const all = acted();
          if (all.length > 0) {
            void operations.star(all, !all.every((contact) => contact.data.favorite));
          }
        },
      },
      {
        keys: 'Delete',
        label: t.actions.delete,
        run: () => {
          const all = acted();
          const [one] = all;
          if (!one) return;
          selection.clear();
          if (all.length === 1 && abilitiesOf(one, providerOf(providers, one)).received) {
            dialogs.leave(one);
          } else void operations.remove(all);
        },
      },
    ],
    { group: t.frame.group },
  );

  return { selection, chosen };
}
