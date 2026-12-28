import { randomUUID } from 'node:crypto';
import type { LabelColor } from '@ismou-workspace/contacts-contracts/api';
import { index, integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

/** The contacts app's labels: each account's own, never shared. */
export const labels = sqliteTable(
  'labels',
  {
    id: text()
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    /** Account id (OIDC `sub`) of the account the label is for. */
    accountId: text().notNull(),
    name: text().notNull(),
    color: text().$type<LabelColor>().notNull(),
    createdAt: integer({ mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [index('labels_account_id_index').on(table.accountId)],
);

/**
 * The contacts a label holds, by reference: a contact of any provider and owner, which the app
 * never copies. A reference no provider answers for any more is simply not shown.
 */
export const labelMembers = sqliteTable(
  'label_members',
  {
    labelId: text()
      .notNull()
      .references(() => labels.id, { onDelete: 'cascade' }),
    providerId: text().notNull(),
    ownerId: text().notNull(),
    contactId: text().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.labelId, table.providerId, table.ownerId, table.contactId] }),
    index('label_members_contact_index').on(table.providerId, table.ownerId, table.contactId),
  ],
);
