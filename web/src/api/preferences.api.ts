import {
  CONTACTS_API_PATHS,
  ContactsPreferencesSchema,
} from '@ismou-workspace/contacts-contracts/api';
import { fetchJson } from '@ismou-workspace/web-kit';

/** How the account wants its lists: changed in Settings only. */
export function fetchPreferences(signal?: AbortSignal) {
  return fetchJson(CONTACTS_API_PATHS.preferences, ContactsPreferencesSchema, { signal });
}
