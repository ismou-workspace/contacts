import {
  AssistantActionError,
  entityKey,
  useAssistantAction,
  useAssistantContext,
} from '@ismou-workspace/app-react';
import type { Label } from '@ismou-workspace/contacts-contracts/api';
import type { PageEntity } from '@ismou-workspace/contracts';
import { useNavigate } from 'react-router';
import { z } from 'zod';
import { contactDisplayName } from '../contacts/contact-display-name';
import type { ContactEntity } from '../contacts/contact-entity';
import type { ContactView } from '../contacts/contact-groups';
import { useContactLocation } from '../contacts/use-contact-location';
import { useAllContacts } from '../contacts/use-contacts';

const OpenContactInput = z.object({
  providerId: z.string().min(1),
  ownerId: z.string().min(1),
  id: z.string().min(1),
});

const FilterByLabelInput = z.object({
  /** A label's name or id; `null`: every contact. */
  label: z.string().trim().min(1).nullable(),
});

/** What each view lists, for the model, in English. */
const VIEW_DESCRIPTIONS: Record<ContactView, string> = {
  all: 'Every contact the person reaches, at every provider, alphabetically.',
  shared: 'The contacts others shared with the person.',
  recent: 'The contacts added lately.',
  company: 'The contacts, by company.',
};

/**
 * Tells the platform's assistant what the contact list shows (the view or the label, the search,
 * the contacts and the one open) and lets it open a contact and filter the list by a label.
 */
export function useContactsAssistant({
  title,
  contacts,
  labels,
  label,
}: {
  /** The list's title, as the page heads it. */
  title: string;
  /** The contacts listed, in their order; `undefined` while loading. */
  contacts: readonly ContactEntity[] | undefined;
  /** The account's labels; `undefined` while loading. */
  labels: readonly Label[] | undefined;
  /** The label the list shows the contacts of. */
  label: Label | undefined;
}) {
  const navigate = useNavigate();
  const location = useContactLocation();
  const { search, view, selected } = location;
  const everyContact = useAllContacts().data?.entities;
  const listed = contacts ?? [];
  const isListed = (key: string) => listed.some((contact) => entityKey(contact) === key);
  const openKey =
    selected &&
    entityKey({
      providerId: selected.providerId,
      ownerId: selected.ownerId,
      id: selected.contactId,
    });
  const open = everyContact?.find((contact) => entityKey(contact) === openKey);

  const description = [
    label ? `The contacts of the label "${label.name}".` : VIEW_DESCRIPTIONS[view],
    search && `Only those matching "${search}".`,
    contacts === undefined ? 'They are loading.' : `${listed.length} contacts listed.`,
    labels &&
      (labels.length > 0
        ? `The person's labels: ${labels.map(({ name }) => `"${name}"`).join(', ')}.`
        : 'The person has no labels.'),
    open && `Open beside the list: "${contactDisplayName(open.data)}".`,
  ]
    .filter(Boolean)
    .join(' ');

  // The open contact first: it may lie outside the list (a search, another label).
  const shown = open && openKey && !isListed(openKey) ? [open, ...listed] : listed;
  useAssistantContext({
    title,
    description,
    entities: shown.map(
      (contact): PageEntity => ({
        type: contact.type,
        providerId: contact.providerId,
        ownerId: contact.ownerId,
        id: contact.id,
        via: contact.access.via,
        title: contactDisplayName(contact.data),
        selected: entityKey(contact) === openKey,
      }),
    ),
  });

  useAssistantAction({
    name: 'open_contact',
    description:
      'Opens a contact the person reaches beside the list: its details, and its form when the person may change it. A contact outside the list opens in the list of every contact.',
    input: OpenContactInput,
    run: (ref) => {
      const key = entityKey(ref);
      const contact = everyContact?.find((candidate) => entityKey(candidate) === key);
      if (!contact) throw new AssistantActionError('No such contact: it is gone, or out of reach.');
      if (isListed(key)) location.openContact(contact);
      else location.showContact(contact);
      return { opened: contactDisplayName(contact.data) };
    },
  });

  useAssistantAction({
    name: 'filter_by_label',
    description:
      'Lists only the contacts of a label, given its name or its id; `null` lists every contact again. The open contact stays open.',
    input: FilterByLabelInput,
    run: ({ label: wanted }) => {
      if (wanted === null) {
        navigate(location.viewTo('all'));
        return { label: null };
      }
      const found =
        labels?.find(({ id }) => id === wanted) ??
        labels?.find(({ name }) => name.toLocaleLowerCase() === wanted.toLocaleLowerCase());
      if (!found) {
        throw new AssistantActionError(
          labels === undefined ? 'The labels are still loading.' : `No label "${wanted}".`,
        );
      }
      navigate(location.labelTo(found.id));
      return { label: found.name };
    },
  });
}
