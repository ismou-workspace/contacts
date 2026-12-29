import { describe, expect, it } from 'vitest';
import { providerMark } from '../../src/features/directory/provider-mark';

describe('a provider’s mark', () => {
  it('is Google’s logo for Google, the cloud for the other servers', () => {
    expect(providerMark({ id: 'google' })).toBe('google');
    expect(providerMark({ id: 'dav' })).toBe('nextcloud');
  });
});
