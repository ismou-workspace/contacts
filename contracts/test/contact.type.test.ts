import {
  EntityTypeDefinitionSchema,
  levelPermissions,
  shareLevelOf,
  typePermissionsOf,
} from '@ismou-workspace/contracts';
import { describe, expect, it } from 'vitest';
import {
  type ContactFields,
  ContactInputSchema,
  ContactSchema,
  contactFieldsOf,
  contactInputOf,
  contactType,
} from '../src/index.ts';

const AVATAR = { kind: 'generated', seed: '7f8a3c1e-2b4d-4e6f-8a9b-0c1d2e3f4a5b' } as const;
const CREATED_BY = { accountId: 'ada', appId: 'contacts' };

describe('contacts.contact', () => {
  it('is a valid definition, its JSON Schema describing the data', () => {
    expect(EntityTypeDefinitionSchema.parse(contactType)).toEqual(contactType);
    expect(contactType.version).toBe(2);
    expect(contactType.schema).toMatchObject({
      type: 'object',
      properties: expect.objectContaining({
        firstName: expect.anything(),
        emails: expect.anything(),
        note: expect.anything(),
      }),
    });
  });

  it('has its permissions as scopes, and the three share levels', () => {
    expect(typePermissionsOf(contactType)).toEqual([
      'contacts.contact:read',
      'contacts.contact:write',
      'contacts.contact:share',
    ]);
    expect(levelPermissions(contactType, 'writer')).toEqual(['read', 'write']);
    expect(shareLevelOf(contactType, ['share'])).toBe('custom');
    expect(shareLevelOf(contactType, ['write', 'share'])).toBe('manager');
  });

  it('turns empty form values into nulls', () => {
    expect(ContactInputSchema.parse({ firstName: ' Ada ', email: '', birthday: '' })).toEqual({
      firstName: 'Ada',
      lastName: '',
      email: null,
      phone: null,
      company: null,
      birthday: null,
    });
  });

  it('reads the data of a provider still at version 1, its email and phone as lists', () => {
    const contact = ContactSchema.parse({
      firstName: 'Ada',
      lastName: 'Lovelace',
      email: 'ada@example.com',
      phone: '+44 20 7946 0000',
      company: null,
      birthday: null,
      avatar: AVATAR,
      createdBy: CREATED_BY,
    });
    expect(contact.emails).toEqual([{ address: 'ada@example.com', type: 'other', label: null }]);
    expect(contact.phones).toEqual([{ number: '+44 20 7946 0000', type: 'mobile', label: null }]);
    expect(contact).toMatchObject({ middleName: null, addresses: [], note: null, favorite: false });
  });

  it('keeps the label of custom types only', () => {
    const input = ContactInputSchema.parse({
      firstName: 'Ada',
      phones: [
        { number: '1', type: 'custom', label: ' Boat ' },
        { number: '2', type: 'work', label: 'Ignored' },
      ],
    });
    expect(input.phones).toEqual([
      { number: '1', type: 'custom', label: 'Boat' },
      { number: '2', type: 'work', label: null },
    ]);
  });
});

describe('contactFieldsOf', () => {
  const stored = contactFieldsOf(
    ContactInputSchema.parse({
      firstName: 'Ada',
      middleName: 'King',
      emails: [
        { address: 'ada@work.example', type: 'work' },
        { address: 'ada@home.example', type: 'home' },
      ],
      phones: [{ number: '1', type: 'home' }],
      note: 'Met at the Analytical Society.',
    }),
  );

  it('derives email and phone from the lists', () => {
    expect(stored).toMatchObject({ email: 'ada@work.example', phone: '1', favorite: false });
  });

  it('keeps what a client of version 1 leaves out, changing the first email it knows', () => {
    const updated = contactFieldsOf(
      ContactInputSchema.parse({
        firstName: 'Ada',
        email: 'ada@new.example',
        phone: '1',
        company: 'Babbage & Co',
      }),
      stored,
    );
    expect(updated).toMatchObject({
      middleName: 'King',
      note: 'Met at the Analytical Society.',
      company: 'Babbage & Co',
      email: 'ada@new.example',
      emails: [
        { address: 'ada@new.example', type: 'work', label: null },
        { address: 'ada@home.example', type: 'home', label: null },
      ],
      phones: [{ number: '1', type: 'home', label: null }],
    });
  });

  it('removes the first email when a client of version 1 empties it', () => {
    const updated = contactFieldsOf(
      ContactInputSchema.parse({ firstName: 'Ada', email: '', phone: '1' }),
      stored,
    );
    expect(updated.emails.map(({ address }) => address)).toEqual(['ada@home.example']);
    expect(updated.email).toBe('ada@home.example');
  });

  it('recreates the same fields from a contact (moving it elsewhere)', () => {
    const contact = { ...stored, avatar: AVATAR, createdBy: CREATED_BY };
    const recreated: ContactFields = contactFieldsOf(
      ContactInputSchema.parse(contactInputOf(contact)),
    );
    expect(recreated).toEqual(stored);
  });

  it('accepts a birthday or a date without a year, and refuses an impossible one', () => {
    const parse = (birthday: string) =>
      ContactInputSchema.safeParse({ firstName: 'Ada', birthday });
    expect(parse('--05-12').success).toBe(true);
    expect(parse('--02-29').success).toBe(true);
    expect(parse('1990-05-12').success).toBe(true);
    expect(parse('--02-30').success).toBe(false);
    expect(parse('--13-01').success).toBe(false);
    expect(parse('05-12').success).toBe(false);
    expect(
      ContactInputSchema.safeParse({
        firstName: 'Ada',
        dates: [{ date: '--06-01', type: 'anniversary', label: null }],
      }).success,
    ).toBe(true);
  });
});
