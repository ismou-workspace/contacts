import { describe, expect, it } from 'vitest';
import { rankContacts, recentContacts } from '../../../src/features/search/use-contact-search';
import { contactEntity } from '../../support/contact-fixtures';

describe('recentContacts', () => {
  it('keeps the contacts changed last, the latest first, and leaves out undated ones', () => {
    const old = contactEntity(
      { firstName: 'Old' },
      { createdAt: '2026-01-01T10:00:00.000Z', updatedAt: '2026-01-01T10:00:00.000Z' },
    );
    const edited = contactEntity(
      { firstName: 'Edited' },
      { createdAt: '2026-01-01T10:00:00.000Z', updatedAt: '2026-11-01T10:00:00.000Z' },
    );
    const created = contactEntity(
      { firstName: 'Created' },
      { createdAt: '2026-10-01T10:00:00.000Z', updatedAt: null },
    );
    const undated = contactEntity({ firstName: 'Undated' }, { createdAt: null, updatedAt: null });

    const names = (contacts: ReturnType<typeof recentContacts>) =>
      contacts.map(({ data }) => data.firstName);
    expect(names(recentContacts([old, undated, created, edited], 5))).toEqual([
      'Edited',
      'Created',
      'Old',
    ]);
    expect(names(recentContacts([old, created, edited], 2))).toEqual(['Edited', 'Created']);
  });
});

describe('rankContacts', () => {
  it('puts the contacts whose name holds the query first, without case nor accents', () => {
    const byEmail = contactEntity({
      firstName: 'Ada',
      lastName: 'Lovelace',
      email: 'ada@helene.example',
    });
    const byName = contactEntity({ firstName: 'Hélène', lastName: 'Martin' });
    const byCompany = contactEntity({ firstName: 'Bob', lastName: 'Ross', company: 'Helene Inc' });

    expect(
      rankContacts([byEmail, byName, byCompany], 'helene').map(({ data }) => data.firstName),
    ).toEqual(['Hélène', 'Ada', 'Bob']);
  });
});
