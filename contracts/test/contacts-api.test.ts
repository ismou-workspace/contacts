import { LiveTopicSchema } from '@ismou-workspace/contracts';
import { describe, expect, it } from 'vitest';
import { CONTACTS_TOPICS } from '../src/api/index.ts';

describe('CONTACTS_TOPICS', () => {
  it('names topics the core takes', () => {
    for (const topic of Object.values(CONTACTS_TOPICS)) {
      expect(LiveTopicSchema.safeParse(topic).success).toBe(true);
    }
  });
});
