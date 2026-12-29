import { entityKey, useDirectoryAccounts } from '@ismou-workspace/app-react';
import { useLocale } from '@ismou-workspace/translations/react';
import {
  Directory,
  type DirectoryEntry,
  type DirectoryGroup,
  ProviderSource,
  type RowSelection,
} from '@ismou-workspace/ui';
import { StarIcon } from '@phosphor-icons/react';
import { useLocation, useNavigate } from 'react-router';
import { personPath } from '../../app.paths';
import { useMessages } from '../../translations';
import { useContactMenu, useMailUrl } from '../contacts/contact-actions';
import { contactDisplayName, contactSortName } from '../contacts/contact-display-name';
import type { ContactEntity } from '../contacts/contact-entity';
import { byCompany, byRecency } from '../contacts/contact-groups';
import { contactLine, levelWords, workWords } from '../contacts/contact-words';
import { providerOf, useContacts } from '../contacts/use-contacts';
import { usePreferences } from '../contacts/use-preferences';
import { providerMark } from './provider-mark';

/** How rows are arranged, and what their second line says. */
export type Arrangement = 'name' | 'shared' | 'recent' | 'company';

/** Contacts as rows: by letter, or in the parts the sort makes. */
export function ContactRows({
  contacts,
  arrangement = 'name',
  flat = false,
  selection,
}: {
  contacts: readonly ContactEntity[];
  arrangement?: Arrangement;
  /** One list in the order given, not by letter. */
  flat?: boolean;
  selection: RowSelection;
}) {
  const t = useMessages();
  const locale = useLocale();
  const navigate = useNavigate();
  const location = useLocation();
  const { providers } = useContacts();
  const { sortBy, photosInLists } = usePreferences();
  const menu = useContactMenu();
  const mailUrl = useMailUrl();
  const owners = useDirectoryAccounts(
    arrangement === 'shared' ? contacts.map((contact) => contact.ownerId) : [],
  );
  const from = `${location.pathname}${location.search}`;
  // No dragging on a phone: a long press chooses there.
  const draggable = window.matchMedia?.('(hover: hover)').matches ?? true;

  const lineOf = (contact: ContactEntity) => {
    if (arrangement === 'company') return workWords(contact.data);
    if (arrangement === 'shared') {
      return t.list.sharedBy(
        owners.get(contact.ownerId)?.name ?? t.list.someone,
        levelWords(t, contact.access.permissions),
      );
    }
    return contactLine(contact.data);
  };

  const entryOf = (contact: ContactEntity): DirectoryEntry => {
    const key = entityKey(contact);
    const { data } = contact;
    const provider = providerOf(providers, contact);
    const name = contactDisplayName(data);
    const [email] = data.emails;
    const [phone] = data.phones;
    const line = lineOf(contact);
    return {
      id: key,
      name,
      sortName: contactSortName(data, sortBy),
      ...(line && { detail: line }),
      ...(data.avatar.kind === 'file' ? { photo: data.avatar.url } : { seed: data.avatar.seed }),
      ...(phone && { phone: phone.number }),
      ...(email && { email: email.address, emailHref: mailUrl(email.address) }),
      end: (
        <>
          {data.favorite && (
            <StarIcon weight="fill" role="img" aria-label={t.list.favourite} className="size-4" />
          )}
          {provider?.external && (
            <ProviderSource provider={providerMark(provider)} label={provider.name} />
          )}
        </>
      ),
      onOpen: () => navigate(personPath(contact), { state: { from } }),
      selection: selection.rowPick(key),
      actions: menu(contact),
      ...(draggable && { drag: { id: key, label: name } }),
    };
  };

  const groups: DirectoryGroup[] | undefined =
    arrangement === 'recent'
      ? byRecency(contacts).map((group) => ({
          id: group.id,
          title: t.list[group.id],
          entries: group.contacts.map(entryOf),
        }))
      : arrangement === 'company'
        ? byCompany(contacts, locale).map((group) => ({
            id: group.company ?? '',
            title: group.company ?? t.list.noCompany,
            entries: group.contacts.map(entryOf),
          }))
        : undefined;

  return (
    <Directory
      entries={groups ? [] : contacts.map(entryOf)}
      {...(groups && { groups })}
      flat={flat}
      photos={photosInLists}
    />
  );
}
