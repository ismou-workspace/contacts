import type { ContactsPreferences } from '@ismou-workspace/contacts-contracts/api';
import { eq } from 'drizzle-orm';
import type { ContactsDatabase } from '../../database/contacts-database';
import { preferences } from './preferences.entity';

export function createPreferencesRepository(database: ContactsDatabase) {
  return {
    find(accountId: string): ContactsPreferences | undefined {
      const row = database
        .select()
        .from(preferences)
        .where(eq(preferences.accountId, accountId))
        .get();
      return row && { sortBy: row.sortBy, photosInLists: row.photosInLists };
    },

    save(accountId: string, values: ContactsPreferences): void {
      database
        .insert(preferences)
        .values({ accountId, ...values })
        .onConflictDoUpdate({ target: preferences.accountId, set: values })
        .run();
    },

    delete(accountId: string): void {
      database.delete(preferences).where(eq(preferences.accountId, accountId)).run();
    },
  };
}

export type PreferencesRepository = ReturnType<typeof createPreferencesRepository>;
