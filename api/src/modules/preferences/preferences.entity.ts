import type { ContactSort } from '@ismou-workspace/contacts-contracts/api';
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

/** How each account likes its contacts shown; no row: the defaults. */
export const preferences = sqliteTable('preferences', {
  accountId: text().primaryKey(),
  sortBy: text().$type<ContactSort>().notNull().default('first-name'),
  photosInLists: integer({ mode: 'boolean' }).notNull().default(true),
});
