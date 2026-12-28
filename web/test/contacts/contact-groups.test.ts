import { describe, expect, it } from 'vitest';
import { contactSortName } from '../../src/features/contacts/contact-display-name';
import { byCompany, byRecency, matches } from '../../src/features/contacts/contact-groups';
import { contact, label } from '../support/contacts-app';

const now = new Date('2026-03-20T12:00:00');
const added = (name: string, createdAt: string | null) =>
  contact({ firstName: name, lastName: '' }, { createdAt });
const names = (contacts: readonly { data: { firstName: string } }[]) =>
  contacts.map((one) => one.data.firstName);

describe('arranging contacts', () => {
  it('parts them by recency, a contact without a date in Earlier', () => {
    const groups = byRecency(
      [
        added('old', '2025-01-01T10:00:00'),
        added('none', null),
        added('month', '2026-03-01T10:00:00'),
        added('week', '2026-03-16T10:00:00'),
        added('today', '2026-03-20T08:00:00'),
      ],
      now,
    );
    expect(groups.map(({ id, contacts }) => [id, names(contacts)])).toEqual([
      ['today', ['today']],
      ['thisWeek', ['week']],
      ['thisMonth', ['month']],
      ['earlier', ['old', 'none']],
    ]);
  });

  it('parts them by company, whatever the case and accents, those without last', () => {
    const at = (firstName: string, company: string | null) =>
      contact({ firstName, lastName: '', company });
    const groups = byCompany(
      [at('a', null), at('b', 'Zoo'), at('c', 'école'), at('d', 'Ecole')],
      'fr',
    );
    expect(groups.map(({ company, contacts }) => [company, names(contacts)])).toEqual([
      ['école', ['c', 'd']],
      ['Zoo', ['b']],
      [null, ['a']],
    ]);
  });

  it('files by last name when asked', () => {
    expect(contactSortName({ firstName: 'Grace', lastName: 'Hopper' }, 'last-name')).toBe(
      'Hopper Grace',
    );
    expect(contactSortName({ firstName: 'Grace', lastName: '' }, 'last-name')).toBe('Grace');
  });

  it('finds by a number written otherwise, a note or a label', () => {
    const one = contact({
      note: 'Brings the coffee.',
      phones: [{ number: '+33 6 12 34 56 78', type: 'mobile', label: null }],
    });
    const labels = [label('Neighbours', [one])];
    const found = ['06 12', 'coffee', 'neighb', 'dromedary'].map((text) =>
      matches(one, text, labels),
    );
    expect(found).toEqual([true, true, true, false]);
  });
});
