import { describe, expect, it } from 'vitest';
import { isContact, memberOf } from '../../src/features/contacts/contact-entity';
import { CAMILLE, contact } from '../support/contacts-app';

describe('contact references', () => {
  const one = contact({}, { providerId: 'google' });

  it('names a contact among every provider’s by provider, owner and id', () => {
    const member = memberOf(one);
    expect(member).toEqual({ providerId: 'google', ownerId: one.ownerId, contactId: one.id });
    expect(isContact(one, member)).toBe(true);
    expect(isContact(one, undefined)).toBe(false);
  });

  it('tells apart the same id at another provider or of another owner', () => {
    const member = memberOf(one);
    expect(isContact({ ...one, providerId: 'contacts' }, member)).toBe(false);
    expect(isContact({ ...one, ownerId: CAMILLE }, member)).toBe(false);
  });
});
