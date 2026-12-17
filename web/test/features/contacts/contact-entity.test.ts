import { describe, expect, it } from 'vitest';
import { isContact, memberOf } from '../../../src/features/contacts/contact-entity';
import { mixesProviders, providerOf } from '../../../src/features/contacts/use-contacts';
import { contactEntity, providerSummary, SOMEONE_ELSE } from '../../support/contact-fixtures';

describe('contact references', () => {
  const contact = contactEntity({}, { providerId: 'google' });

  it('names a contact among every provider’s by provider, owner and id', () => {
    const member = memberOf(contact);

    expect(member).toEqual({
      providerId: 'google',
      ownerId: contact.ownerId,
      contactId: contact.id,
    });
    expect(isContact(contact, member)).toBe(true);
    expect(isContact(contact, undefined)).toBe(false);
  });

  it('tells apart the same id at another provider or of another owner', () => {
    const member = memberOf(contact);

    expect(isContact({ ...contact, providerId: 'contacts' }, member)).toBe(false);
    expect(isContact({ ...contact, ownerId: SOMEONE_ELSE }, member)).toBe(false);
  });
});

describe('mixesProviders', () => {
  const contacts = providerSummary('contacts', 'Contacts');
  const google = providerSummary('google', 'Google', { consented: false });

  it('names each row’s provider when several provide the list’s contacts', () => {
    const listed = [{ providerId: 'contacts' }, { providerId: 'google' }];

    expect(mixesProviders([contacts, google], listed)).toBe(true);
    // Reachable but holding none of the list, and storing none of the account's own.
    expect(mixesProviders([contacts, google], [{ providerId: 'contacts' }])).toBe(false);
    expect(mixesProviders(undefined, listed)).toBe(false);
  });

  it('leaves out a provider that is unreachable, or a bridge turned off', () => {
    const listed = [{ providerId: 'contacts' }, { providerId: 'google' }];

    expect(mixesProviders([contacts, { ...google, available: false }], listed)).toBe(false);
    expect(
      mixesProviders([contacts, providerSummary('mail', 'Mail', { active: false })], listed),
    ).toBe(false);
  });

  it('finds the provider of a contact', () => {
    expect(providerOf([contacts, google], { providerId: 'google' })).toBe(google);
    expect(providerOf([contacts], { providerId: 'google' })).toBeUndefined();
  });
});
