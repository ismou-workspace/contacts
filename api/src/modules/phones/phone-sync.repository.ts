import { and, asc, eq, lt } from 'drizzle-orm';
import type { ContactsDatabase } from '../../database/contacts-database';
import { phoneSyncs } from './phone-sync.entity';

/** A phone's last report, as stored. */
export type PhoneSync = typeof phoneSyncs.$inferSelect;

export function createPhoneSyncRepository(database: ContactsDatabase) {
  const ofDevice = (accountId: string, deviceId: string) =>
    and(eq(phoneSyncs.accountId, accountId), eq(phoneSyncs.deviceId, deviceId));

  return {
    /** By name. */
    listByAccount(accountId: string): PhoneSync[] {
      return database
        .select()
        .from(phoneSyncs)
        .where(eq(phoneSyncs.accountId, accountId))
        .orderBy(asc(phoneSyncs.name), asc(phoneSyncs.deviceId))
        .all();
    },

    save(sync: PhoneSync): void {
      database
        .insert(phoneSyncs)
        .values(sync)
        .onConflictDoUpdate({ target: [phoneSyncs.accountId, phoneSyncs.deviceId], set: sync })
        .run();
    },

    delete(accountId: string, deviceId: string): void {
      database.delete(phoneSyncs).where(ofDevice(accountId, deviceId)).run();
    },

    deleteByAccount(accountId: string): void {
      database.delete(phoneSyncs).where(eq(phoneSyncs.accountId, accountId)).run();
    },

    deleteReportedBefore(before: Date): void {
      database.delete(phoneSyncs).where(lt(phoneSyncs.reportedAt, before)).run();
    },
  };
}

export type PhoneSyncRepository = ReturnType<typeof createPhoneSyncRepository>;
