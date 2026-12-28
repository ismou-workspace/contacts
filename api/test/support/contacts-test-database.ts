import { resolve } from 'node:path';
import { IN_MEMORY_DATABASE } from '@ismou-workspace/server-kit';
import { openContactsDatabase } from '../../src/database/contacts-database';

/** In-memory database migrated with the app's real `drizzle/` folder. */
export function createContactsTestDatabase() {
  return openContactsDatabase({
    databasePath: IN_MEMORY_DATABASE,
    migrationsFolder: resolve(import.meta.dirname, '../../drizzle'),
  }).database;
}
