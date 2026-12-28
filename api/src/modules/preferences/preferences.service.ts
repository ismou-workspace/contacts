import type { CoreChangesClient } from '@ismou-workspace/app-server';
import { CONTACTS_TOPICS, type ContactsPreferences } from '@ismou-workspace/contacts-contracts/api';
import type { PreferencesRepository } from './preferences.repository';

const DEFAULT_CONTACTS_PREFERENCES: ContactsPreferences = {
  sortBy: 'first-name',
  photosInLists: true,
};

export interface PreferencesServiceOptions {
  preferences: PreferencesRepository;
  /** Tells the account's pages its preferences changed (fire and forget). */
  changes: Pick<CoreChangesClient, 'topic'>;
}

/** How each account likes its contacts shown: the only writer of it. */
export function createPreferencesService({ preferences, changes }: PreferencesServiceOptions) {
  const get = (accountId: string): ContactsPreferences =>
    preferences.find(accountId) ?? DEFAULT_CONTACTS_PREFERENCES;

  return {
    get,

    set(accountId: string, patch: Partial<ContactsPreferences>): void {
      preferences.save(accountId, { ...get(accountId), ...patch });
      void changes.topic(accountId, CONTACTS_TOPICS.preferences);
    },

    deleteForAccount: (accountId: string) => preferences.delete(accountId),
  };
}

export type PreferencesService = ReturnType<typeof createPreferencesService>;
