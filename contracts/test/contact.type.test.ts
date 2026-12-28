import {
  EntityTypeDefinitionSchema,
  levelPermissions,
  modelToolName,
  resolveView,
  shareLevelOf,
  typePermissionsOf,
} from '@ismou-workspace/contracts';
import { describe, expect, it } from 'vitest';
import {
  AddContactSchema,
  type Contact,
  ContactInputSchema,
  ContactPatchSchema,
  ContactSchema,
  contactFieldsOf,
  contactFullName,
  contactInputOf,
  contactSearchRank,
  contactType,
} from '../src/index.ts';

const AVATAR = { kind: 'generated', seed: '7f8a3c1e-2b4d-4e6f-8a9b-0c1d2e3f4a5b' } as const;
const CREATED_BY = { accountId: 'ada', appId: 'contacts' };

const fields = contactFieldsOf({
  firstName: 'Zoé',
  lastName: 'Dupont',
  company: 'Analytical Society',
  emails: [{ address: 'zoe@example.com', type: 'work', label: null }],
  phones: [{ number: '+33 6 12 34 56 78', type: 'mobile', label: null }],
});

const contact: Contact = {
  ...fields,
  fullName: contactFullName(fields),
  favorite: false,
  avatar: AVATAR,
  createdBy: CREATED_BY,
};

describe('contacts.contact', () => {
  it('is a valid definition, shared and searched', () => {
    expect(EntityTypeDefinitionSchema.parse(contactType)).toEqual(contactType);
    expect(contactType).toMatchObject({ version: 1, searchable: true, titleFields: ['fullName'] });
    expect(typePermissionsOf(contactType)).toEqual([
      'contacts.contact:read',
      'contacts.contact:write',
      'contacts.contact:share',
    ]);
    expect(levelPermissions(contactType, 'writer')).toEqual(['read', 'write']);
    expect(shareLevelOf(contactType, ['write', 'share'])).toBe('manager');
  });

  it('reads its data as written, without an email or a phone of its own', () => {
    expect(ContactSchema.parse(contact)).toEqual(contact);
    expect(Object.keys(ContactSchema.shape)).not.toContain('email');
  });

  it('shows a person by name, address and number', () => {
    const card = resolveView(
      contactType,
      {
        type: contactType.id,
        providerId: 'contacts',
        ownerId: 'ada',
        id: '1',
        updatedAt: null,
        access: { permissions: ['read'], via: null },
        data: contact,
      },
      'fr',
    );
    expect(card).toMatchObject({
      shape: 'person',
      name: 'Zoé Dupont',
      seed: AVATAR.seed,
      email: 'zoe@example.com',
      phone: '+33 6 12 34 56 78',
    });
  });

  it('empties what an input leaves out, and keeps it in a patch', () => {
    expect(ContactInputSchema.parse({ firstName: ' Ada ', birthday: '' })).toMatchObject({
      firstName: 'Ada',
      lastName: '',
      company: null,
      birthday: null,
      emails: [],
    });
    expect(ContactPatchSchema.parse({ company: '' })).toEqual({ company: null });
    expect(ContactPatchSchema.parse({ phones: [] })).toEqual({ phones: [] });
    expect(ContactPatchSchema.safeParse({ firstName: '' }).success).toBe(false);
  });

  it('keeps the label of custom types only', () => {
    const input = ContactInputSchema.parse({
      firstName: 'Ada',
      phones: [
        { number: '1', type: 'custom', label: ' Boat ' },
        { number: '2', type: 'work', label: 'Ignored' },
      ],
    });
    expect(input.phones.map(({ label }) => label)).toEqual(['Boat', null]);
  });

  it('accepts a date without a year, and refuses an impossible one', () => {
    const parse = (birthday: string) =>
      ContactInputSchema.safeParse({ firstName: 'Ada', birthday }).success;
    expect(['--05-12', '--02-29', '1990-05-12'].map(parse)).toEqual([true, true, true]);
    expect(['--02-30', '--13-01', '05-12'].map(parse)).toEqual([false, false, false]);
  });

  it('recreates the same fields from a contact (moving it elsewhere)', () => {
    expect(contactFieldsOf(contactInputOf(contact))).toEqual(fields);
  });

  it('ranks a name above the rest, without case or accents', () => {
    expect(contactSearchRank(fields, 'zoe dup')).toBe(0);
    expect(contactSearchRank(fields, 'zoe analytical')).toBe(1);
    expect(contactSearchRank(fields, 'zoe babbage')).toBeUndefined();
    expect(contactSearchRank(fields, '  ')).toBeUndefined();
  });

  it('finds a phone by its digits, a leading 0 aside', () => {
    for (const search of ['06 12', '0612', '+33 6 12', '34.56', '678']) {
      expect(contactSearchRank(fields, search), search).toBe(1);
    }
    expect(contactSearchRank(fields, '0699')).toBeUndefined();
  });

  it('offers five tools, deleting going to the trash', () => {
    expect(Object.keys(contactType.tools).map((t) => modelToolName(contactType.id, t))).toEqual([
      'contacts_add',
      'contacts_change',
      'contacts_favorite',
      'contacts_remove',
      'contacts_restore',
    ]);
    expect(contactType.tools.remove?.effect).toBe('trash');
    expect(contactType.tools.favorite?.permission).toBe('read');
    expect(AddContactSchema.parse({ firstName: 'Ada' })).toMatchObject({ emails: [], note: null });
  });
});
