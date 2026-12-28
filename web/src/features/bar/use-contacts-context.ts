import { PageActionError, usePageAction } from '@ismou-workspace/app-react';
import { useNavigate } from 'react-router';
import { z } from 'zod';
import { CONTACT_WEB_PATHS, personPath } from '../../app.paths';
import { contactDisplayName } from '../contacts/contact-display-name';
import { useContacts } from '../contacts/use-contacts';

const OpenContact = z.object({
  contact: z.string().describe('The id of the contact, or its full name.'),
});
const ShowPlace = z.object({ place: z.enum(['favourites', 'all', 'labels']) });

/** What Artemis may do in this app: open a contact, show a place. */
export function useContactsBarContext() {
  const navigate = useNavigate();
  const { contacts } = useContacts();
  usePageAction({
    name: 'open_contact',
    description: 'Opens the page of a contact.',
    input: OpenContact,
    run: ({ contact }) => {
      const found = contacts.find(
        (one) =>
          one.id === contact ||
          contactDisplayName(one.data).toLowerCase() === contact.trim().toLowerCase(),
      );
      if (!found) throw new PageActionError(`No contact "${contact}".`);
      navigate(personPath(found));
      return { opened: contactDisplayName(found.data) };
    },
  });
  usePageAction({
    name: 'show_place',
    description: 'Shows the favourites, every contact, or the labels.',
    input: ShowPlace,
    run: ({ place }) => navigate(CONTACT_WEB_PATHS[place]),
  });
}
