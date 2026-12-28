import { describe, expect, it } from 'vitest';
import { readVcards, vcardOf } from '../src/files/index.ts';
import { type Contact, type ContactInput, contactFieldsOf } from '../src/index.ts';

const contact = (input: ContactInput): Contact => ({
  ...contactFieldsOf(input),
  fullName: input.firstName,
  favorite: false,
  avatar: { kind: 'generated', seed: '7f8a3c1e-2b4d-4e6f-8a9b-0c1d2e3f4a5b' },
  createdBy: { accountId: 'ada', appId: 'contacts' },
});

const full: ContactInput = {
  prefix: 'Dr',
  firstName: 'Zoé',
  middleName: 'Q; R, S',
  lastName: 'Dupont',
  suffix: 'Jr',
  nickname: 'Zozo',
  phoneticFirstName: 'Zo-é',
  phoneticLastName: 'Du-pon',
  company: 'Acme, Inc',
  department: 'R;D',
  jobTitle: 'Engineer',
  birthday: '--05-12',
  note: `First line\nSecond, with a comma; and a semicolon \\ ${'é'.repeat(100)}`,
  emails: [
    { address: 'zoe@example.com', type: 'work', label: null },
    { address: 'z@example.com', type: 'custom', label: 'Boat, small' },
    { address: 'm@example.com', type: 'mobile', label: null },
  ],
  phones: [
    { number: '+33 6 12 34 56 78', type: 'workMobile', label: null },
    { number: '01', type: 'homeFax', label: null },
    { number: '02', type: 'main', label: null },
    { number: '03', type: 'custom', label: 'Cabin' },
    { number: '04', type: 'other', label: null },
  ],
  addresses: [
    {
      poBox: '12',
      neighborhood: 'Croix-Rousse',
      street: '1 rue des Lilas\nBâtiment B',
      city: 'Lyon',
      region: 'Rhône',
      postalCode: '69004',
      country: 'France',
      type: 'holiday',
      label: null,
    },
  ],
  websites: [
    { url: 'https://example.com/a,b;c', type: 'homepage', label: null },
    { url: 'https://blog.example.com', type: 'custom', label: 'Recipes' },
  ],
  dates: [
    { date: '2012-06-01', type: 'anniversary', label: null },
    { date: '--04-23', type: 'nameDay', label: null },
    { date: '2020-01-01', type: 'custom', label: 'Moved in' },
  ],
  relations: [
    { name: 'Paul', type: 'colleague', label: null },
    { name: 'Marie', type: 'custom', label: 'Godmother' },
  ],
};

describe('vcardOf', () => {
  const written = vcardOf([
    { id: 'c1', contact: contact(full), photo: { type: 'image/jpeg', base64: 'QUJD' } },
  ]);

  it('writes vCard 3.0', () => {
    expect(written).toContain('BEGIN:VCARD\r\nVERSION:3.0\r\nUID:c1@ismou\r\n');
    expect(written).toContain('BDAY;X-APPLE-OMIT-YEAR=1604:1604-05-12\r\n');
    expect(written).toContain('TYPE=CELL,WORK:+33 6 12 34 56 78');
    expect(written).toContain('PHOTO;ENCODING=b;TYPE=JPEG:QUJD');
    expect(written).not.toContain('VALUE=');
  });

  it('reads back the same contact', () => {
    const { contacts, skipped } = readVcards(written);
    expect(skipped).toBe(0);
    expect(contactFieldsOf(contacts[0]?.input as ContactInput)).toEqual(contactFieldsOf(full));
    expect(contacts[0]?.photo).toEqual({ type: 'image/jpeg', bytes: new Uint8Array([65, 66, 67]) });
  });
});

describe('readVcards', () => {
  it('reads 2.1, its bare parameters and quoted-printable', () => {
    const { contacts } = readVcards(
      [
        'BEGIN:VCARD',
        'VERSION:2.1',
        'N;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:Dupont;Zo=C3=A9',
        'TEL;CELL;VOICE:06 12',
        'EMAIL;INTERNET:zoe@example.com',
        'ORG:Acme, Inc',
        'NOTE;ENCODING=QUOTED-PRINTABLE;CHARSET=ISO-8859-1:=E9t=E9=',
        ' indien=0D=0Afin',
        'PHOTO;JPEG;BASE64:',
        ' QU',
        ' JD',
        '',
        'END:VCARD',
      ].join('\r\n'),
    );
    expect(contacts[0]?.input).toMatchObject({
      firstName: 'Zoé',
      lastName: 'Dupont',
      company: 'Acme, Inc',
      note: 'été indien\nfin',
      phones: [{ number: '06 12', type: 'mobile', label: null }],
      emails: [{ address: 'zoe@example.com', type: 'other', label: null }],
    });
    expect(contacts[0]?.photo?.bytes).toEqual(new Uint8Array([65, 66, 67]));
  });

  it('reads Apple’s 3.0 and 4.0, ignoring a photo given by address', () => {
    const { contacts } = readVcards(
      [
        'BEGIN:VCARD',
        'VERSION:3.0',
        'FN:Ann Lee',
        'item1.TEL;type=pref:123',
        'item1.X-ABLabel:_$!<Mobile>!$_',
        'item2.X-ABRELATEDNAMES:Bo',
        'item2.X-ABLabel:_$!<Spouse>!$_',
        'PHOTO;VALUE=uri:https://example.com/a.jpg',
        'END:VCARD',
        'BEGIN:VCARD',
        'VERSION:4.0',
        'FN:Cy',
        'BDAY:--0512',
        'TEL;VALUE=uri;TYPE="home,voice":tel:+1-555',
        'PHOTO:data:image/png;base64,QUJD',
        'END:VCARD',
      ].join('\n'),
    );
    expect(contacts[0]?.input).toMatchObject({
      firstName: 'Ann Lee',
      phones: [{ number: '123', type: 'mobile' }],
      relations: [{ name: 'Bo', type: 'spouse' }],
    });
    expect(contacts[0]?.photo).toBeUndefined();
    expect(contacts[1]?.input).toMatchObject({
      birthday: '--05-12',
      phones: [{ number: '+1-555', type: 'home' }],
    });
    expect(contacts[1]?.photo?.type).toBe('image/png');
  });

  it('names a card by what it has, and counts those naming nobody', () => {
    const card = (line: string) => `BEGIN:VCARD\nVERSION:3.0\n${line}\nEND:VCARD\n`;
    const { contacts, skipped } = readVcards(
      card('ORG:Acme') + card('EMAIL:not-an-address') + card('NOTE:alone'),
    );
    expect(contacts.map(({ input }) => input.firstName)).toEqual(['Acme']);
    expect(skipped).toBe(2);
  });
});
