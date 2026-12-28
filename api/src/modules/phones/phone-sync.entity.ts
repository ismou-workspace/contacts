import type { PhoneSyncState } from '@ismou-workspace/contacts-contracts/api';
import { integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

/** The last report of each phone synchronising an account's contacts. */
export const phoneSyncs = sqliteTable(
  'phone_syncs',
  {
    accountId: text().notNull(),
    /** Chosen by the phone. */
    deviceId: text().notNull(),
    name: text().notNull(),
    state: text().$type<PhoneSyncState>().notNull(),
    count: integer(),
    lastSyncAt: integer({ mode: 'timestamp_ms' }),
    nextAttemptAt: integer({ mode: 'timestamp_ms' }),
    reportedAt: integer({ mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.accountId, table.deviceId] })],
);
