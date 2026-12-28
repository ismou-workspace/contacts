import { z } from 'zod';

/** How a phone's synchronisation stands. */
export const PHONE_SYNC_STATES = ['on', 'off', 'blocked', 'failed'] as const;
export type PhoneSyncState = (typeof PHONE_SYNC_STATES)[number];

/** A phone names itself: 1 to 100 letters, digits and hyphens. */
export const PhoneDeviceIdSchema = z.string().regex(/^[A-Za-z0-9-]{1,100}$/);

export const PhoneSyncReportSchema = z.object({
  name: z.string().trim().min(1).max(100),
  state: z.enum(PHONE_SYNC_STATES),
  count: z.int().min(0).nullable(),
  lastSyncAt: z.iso.datetime({ offset: true }).nullable(),
  nextAttemptAt: z.iso.datetime({ offset: true }).nullable(),
});

export type PhoneSyncReport = z.infer<typeof PhoneSyncReportSchema>;
