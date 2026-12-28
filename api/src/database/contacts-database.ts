import { type Database, openDatabase } from '@ismou-workspace/server-kit';
import type { ContactsConfig } from '../contacts.config';
import * as schema from './schema';

export type ContactsDatabase = Database<typeof schema>;

/** Opens the contact database and applies pending migrations. */
export function openContactsDatabase(
  config: Pick<ContactsConfig, 'databasePath' | 'migrationsFolder'>,
) {
  return openDatabase({
    path: config.databasePath,
    schema,
    migrationsFolder: config.migrationsFolder,
  });
}
