import type { PhoneSyncReport } from '@ismou-workspace/contacts-contracts/api';
import type { PhoneSync, PhoneSyncRepository } from './phone-sync.repository';

/** A phone silent this long is forgotten. */
const REPORT_KEPT_MS = 90 * 24 * 60 * 60 * 1000;

const dateOf = (instant: string | null) => (instant === null ? null : new Date(instant));

/** The last report of each phone synchronising an account's contacts. */
export function createPhoneSyncService({ phones }: { phones: PhoneSyncRepository }) {
  return {
    list: (accountId: string): PhoneSync[] => phones.listByAccount(accountId),

    report(accountId: string, deviceId: string, report: PhoneSyncReport): void {
      phones.save({
        accountId,
        deviceId,
        name: report.name,
        state: report.state,
        count: report.count,
        lastSyncAt: dateOf(report.lastSyncAt),
        nextAttemptAt: dateOf(report.nextAttemptAt),
        reportedAt: new Date(),
      });
    },

    forget: (accountId: string, deviceId: string) => phones.delete(accountId, deviceId),

    deleteForAccount: (accountId: string) => phones.deleteByAccount(accountId),

    purge(now: Date): void {
      phones.deleteReportedBefore(new Date(now.getTime() - REPORT_KEPT_MS));
    },
  };
}

export type PhoneSyncService = ReturnType<typeof createPhoneSyncService>;
