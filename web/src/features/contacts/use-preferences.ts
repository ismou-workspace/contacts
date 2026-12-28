import { CONTACTS_TOPICS, type ContactsPreferences } from '@ismou-workspace/contacts-contracts/api';
import { useQuery } from '@tanstack/react-query';
import { fetchPreferences } from '../../api/preferences.api';

const DEFAULTS: ContactsPreferences = { sortBy: 'first-name', photosInLists: true };

/** The account's preferences; the defaults until they arrive. */
export function usePreferences(): ContactsPreferences {
  const query = useQuery({
    queryKey: [CONTACTS_TOPICS.preferences],
    queryFn: ({ signal }) => fetchPreferences(signal),
  });
  return query.data ?? DEFAULTS;
}
