import { describe, expect, it } from 'vitest';
import {
  type Contact,
  type ContactInput,
  contactFieldsOf,
  findDuplicates,
  mergeContacts,
  phoneKey,
} from '../src/index.ts';

const contact = (input: ContactInput): Contact => ({
  ...contactFieldsOf(input),
  fullName: input.firstName,
  favorite: false,
  avatar: { kind: 'generated', seed: '7f8a3c1e-2b4d-4e6f-8a9b-0c1d2e3f4a5b' },
  createdBy: { accountId: 'ada', appId: 'contacts' },
});

const email = (address: string) => ({ address, type: 'home' as const, label: null });
const phone = (number: string) => ({ number, type: 'mobile' as const, label: null });

describe('findDuplicates', () => {
  it('compares numbers by their last digits, whatever their format', () => {
    expect(phoneKey('+33 6 12 34 56 78')).toBe(phoneKey('06.12.34.56.78'));
    expect(phoneKey('12 345')).toBeNull();
  });

  it('pairs two contacts once, an address winning over a number', () => {
    const candidates = [
      { key: 'a', contact: contact({ firstName: 'A', phones: [phone('06 12 34 56 78')] }) },
      {
        key: 'b',
        contact: contact({
          firstName: 'B',
          emails: [email('X@example.com')],
          phones: [phone('+33612345678')],
        }),
      },
      { key: 'c', contact: contact({ firstName: 'C', emails: [email('x@example.com')] }) },
    ];
    expect(findDuplicates(candidates)).toEqual([
      { first: 'b', second: 'c', reason: 'email' },
      { first: 'a', second: 'b', reason: 'phone' },
    ]);
  });

  it('ignores a number half the office carries', () => {
    const candidates = Array.from({ length: 6 }, (_, index) => ({
      key: String(index),
      contact: contact({ firstName: 'N', phones: [phone('01 44 55 66 77')] }),
    }));
    expect(findDuplicates(candidates)).toEqual([]);
  });
});

describe('mergeContacts', () => {
  it('keeps the survivor’s values, fills its empty ones and joins the lists', () => {
    const { input, complete } = mergeContacts(
      contact({
        firstName: 'Ada',
        phones: [phone('06 12 34 56 78')],
        note: 'One.',
      }),
      contact({
        firstName: 'Augusta',
        lastName: 'King',
        phones: [phone('+33612345678'), phone('01 02 03 04 05')],
        note: 'Two.',
      }),
    );
    expect(complete).toBe(true);
    expect(input).toMatchObject({ firstName: 'Ada', lastName: 'King', note: 'One.\n\nTwo.' });
    expect(input.phones?.map(({ number }) => number)).toEqual(['06 12 34 56 78', '01 02 03 04 05']);
  });

  it('says when something doesn’t fit', () => {
    const many = (prefix: string) =>
      contact({
        firstName: 'A',
        emails: Array.from({ length: 11 }, (_, i) => email(`${prefix}${i}@example.com`)),
      });
    expect(mergeContacts(many('a'), many('b')).complete).toBe(false);
  });
});
