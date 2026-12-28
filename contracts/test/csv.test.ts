import { describe, expect, it } from 'vitest';
import { readCsv } from '../src/files/index.ts';

describe('readCsv', () => {
  it('reads Google’s columns', () => {
    const { contacts } = readCsv(
      [
        'First Name,Last Name,Birthday,Organization Name,E-mail 1 - Label,E-mail 1 - Value,Phone 1 - Label,Phone 1 - Value,Address 1 - Label,Address 1 - City,Address 1 - Country',
        'Ada,Lovelace,1815-12-10,Analytical,* Work,ada@example.com ::: countess@example.com,Boat,123,Home,London,UK',
      ].join('\n'),
    );
    expect(contacts[0]?.input).toMatchObject({
      firstName: 'Ada',
      lastName: 'Lovelace',
      birthday: '1815-12-10',
      company: 'Analytical',
      emails: [
        { address: 'ada@example.com', type: 'work' },
        { address: 'countess@example.com', type: 'work' },
      ],
      phones: [{ number: '123', type: 'custom', label: 'Boat' }],
      addresses: [{ city: 'London', country: 'UK', type: 'home' }],
    });
  });

  it('reads Outlook’s columns', () => {
    const { contacts } = readCsv(
      [
        'First Name,Last Name,E-mail Address,Home Phone,Business Fax,Mobile Phone,Business Street,Business City,Web Page',
        'Ada,Lovelace,ada@example.com,1,2,3,1 Main St,London,https://example.com',
      ].join('\r\n'),
    );
    expect(contacts[0]?.input).toMatchObject({
      phones: [
        { number: '1', type: 'home' },
        { number: '2', type: 'workFax' },
        { number: '3', type: 'mobile' },
      ],
      addresses: [{ street: '1 Main St', city: 'London', type: 'work' }],
      websites: [{ url: 'https://example.com' }],
    });
  });

  it('reads a French file separated by semicolons, and counts empty names', () => {
    const { contacts, skipped } = readCsv(
      '\uFEFFPrénom;Nom;Société;Courriel;Téléphone;Anniversaire;Ville\n;Dupont;;d@example.com;06;12/5/1990;Lyon\n;;;;;;Paris\n',
    );
    expect(contacts[0]?.input).toMatchObject({
      firstName: 'Dupont',
      lastName: '',
      birthday: '1990-05-12',
      addresses: [{ city: 'Lyon', type: 'other' }],
    });
    expect(skipped).toBe(1);
  });
});
