import { LiveTopicSchema } from '@ismou-workspace/contracts';
import { describe, expect, it } from 'vitest';
import {
  CONTACTS_TOPICS,
  ContactsPreferencesSchema,
  LABEL_COLORS,
  PhoneDeviceIdSchema,
  PhoneSyncReportSchema,
} from '../src/api/index.ts';

describe('CONTACTS_TOPICS', () => {
  it('names topics the core takes', () => {
    for (const topic of Object.values(CONTACTS_TOPICS)) {
      expect(LiveTopicSchema.safeParse(topic).success).toBe(true);
    }
  });
});

describe('the app’s own API', () => {
  it('colours labels with the six tints', () => {
    expect(LABEL_COLORS).toHaveLength(6);
  });

  it('takes preferences and what a phone reports', () => {
    expect(
      ContactsPreferencesSchema.safeParse({ sortBy: 'last-name', photosInLists: false }).success,
    ).toBe(true);
    expect(PhoneDeviceIdSchema.safeParse('a/b').success).toBe(false);
    expect(
      PhoneSyncReportSchema.safeParse({
        name: 'Pixel',
        state: 'on',
        count: 3,
        lastSyncAt: '2026-01-01T10:00:00Z',
        nextAttemptAt: null,
      }).success,
    ).toBe(true);
  });
});
