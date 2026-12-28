import Papa from 'papaparse';
import { searchKey } from '../contact.type.ts';
import {
  type Draft,
  emptyDraft,
  hasAddress,
  inputOf,
  partialDate,
  type ReadContact,
  type ReadContacts,
} from './read-contact.ts';
import { readLabel } from './vcard-kinds.ts';

/* A `.csv` of contacts, as Google, Outlook and spreadsheets write them: a header row first. */

/** The headers of each single field, as `searchKey` compares them. */
const HEADERS = {
  firstName: ['first name', 'given name', 'prenom'],
  middleName: ['middle name', 'additional name', 'deuxieme prenom'],
  lastName: ['last name', 'family name', 'surname', 'nom', 'nom de famille'],
  wholeName: ['name', 'full name', 'display name', 'nom complet'],
  company: [
    'company',
    'organization name',
    'organization 1 - name',
    'organisation',
    'societe',
    'entreprise',
  ],
  department: ['department', 'organization department', 'organization 1 - department', 'service'],
  jobTitle: [
    'job title',
    'title',
    'organization title',
    'organization 1 - title',
    'poste',
    'fonction',
  ],
  nickname: ['nickname', 'surnom'],
  birthday: ['birthday', 'anniversaire'],
  note: ['notes', 'note'],
} as const;

type AddressPart = 'street' | 'poBox' | 'city' | 'region' | 'postalCode' | 'country';

const ADDRESS_PARTS: Record<string, AddressPart> = {
  street: 'street',
  rue: 'street',
  city: 'city',
  ville: 'city',
  region: 'region',
  state: 'region',
  'postal code': 'postalCode',
  'code postal': 'postalCode',
  country: 'country',
  'country/region': 'country',
  pays: 'country',
  'po box': 'poBox',
};

const WORK = /work|business|pro\b|travail/;
const HOME = /home|personal|perso|domicile/;
const MOBILE = /mobile|cell|portable/;

function phoneKind(words: string) {
  if (words.includes('fax')) {
    return WORK.test(words) ? 'workFax' : HOME.test(words) ? 'homeFax' : 'other';
  }
  if (MOBILE.test(words)) return WORK.test(words) ? 'workMobile' : 'mobile';
  if (words.includes('pager')) return 'pager';
  if (words.includes('main')) return 'main';
  return WORK.test(words) ? 'work' : HOME.test(words) ? 'home' : 'other';
}

const emailKind = (words: string) =>
  WORK.test(words) ? 'work' : HOME.test(words) ? 'home' : MOBILE.test(words) ? 'mobile' : 'other';

/** `YYYY-MM-DD`, `--MM-DD` or `D/M/YYYY`. */
function birthdayOf(value: string): string | null {
  const iso = /^(\d{4}|-)-(\d{2})-(\d{2})$/.exec(value);
  if (iso) return partialDate(iso[1] === '-' ? null : (iso[1] ?? null), iso[2] ?? '', iso[3] ?? '');
  const local = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
  return local ? partialDate(local[3] ?? null, local[2] ?? '', local[1] ?? '') : null;
}

/** Several values of one cell, as Google writes them. */
const valuesOf = (cell: string) =>
  cell
    .split(' ::: ')
    .map((value) => value.trim())
    .filter(Boolean);

function draftOf(headers: readonly string[], row: readonly string[]): Draft {
  const draft = emptyDraft();
  const cells = new Map(headers.map((header, index) => [header, row[index]?.trim() ?? '']));
  for (const [field, names] of Object.entries(HEADERS)) {
    const value = names.map((name) => cells.get(name)).find(Boolean);
    if (!value) continue;
    if (field === 'birthday') draft.birthday = birthdayOf(value);
    else draft[field as Exclude<keyof typeof HEADERS, 'birthday'>] = value;
  }
  const addresses = new Map<string, Partial<Record<AddressPart, string>>>();
  for (const [header, value] of cells) {
    if (!value) continue;
    // Google: `Address 1 - City`; Outlook: `Home City`; else the part alone.
    const address =
      /^(address \d+) - (.+)$/.exec(header) ?? /^(?:(home|business|other) )?(.+)$/.exec(header);
    const part = address?.[2] ? ADDRESS_PARTS[address[2]] : undefined;
    if (part) {
      const key = address?.[1] ?? '';
      addresses.set(key, { ...addresses.get(key), [part]: value });
      continue;
    }
    if (/ - (type|label)$/.test(header)) continue;
    const base = header.replace(/ - value$/, '');
    const named = (cells.get(`${base} - label`) || cells.get(`${base} - type`) || '')
      .replace(/^\*\s*/, '')
      .trim();
    const words = searchKey(named || header);
    const kindOf = <Kind extends string>(kind: Kind, kinds: readonly Kind[]) =>
      named && kind === 'other' && words !== 'other'
        ? readLabel(named, kinds)
        : { type: kind, label: null };
    if (/^(e-?mail|courriel|mail)/.test(header) && value.includes('@')) {
      for (const address of valuesOf(value)) {
        draft.emails.push({
          address,
          ...kindOf(emailKind(words), ['home', 'work', 'mobile', 'other']),
        });
      }
    } else if (/phone|\b(mobile|tel|fax|pager)\b/.test(header)) {
      for (const number of valuesOf(value)) {
        const kind = phoneKind(named ? words : searchKey(header));
        draft.phones.push({ number, ...kindOf(kind, [kind, 'other']) });
      }
    } else if (/^(website|web page|site web)/.test(header)) {
      for (const url of valuesOf(value)) draft.websites.push({ url, type: 'other', label: null });
    }
  }
  for (const [key, address] of addresses) {
    const named = cells.get(`${key} - label`) || cells.get(`${key} - type`) || key;
    const words = searchKey(named);
    const type = WORK.test(words) ? 'work' : HOME.test(words) ? 'home' : 'other';
    const read = { ...address, type, label: null } as const;
    if (hasAddress(read)) draft.addresses.push(read);
  }
  return draft;
}

/** The contacts of a `.csv` file. A row naming nobody is counted. */
export function readCsv(text: string): ReadContacts {
  const { data } = Papa.parse<string[]>(text.replace(/^\uFEFF/, ''), {
    delimitersToGuess: [',', ';', '\t'],
    skipEmptyLines: 'greedy',
  });
  const [first = [], ...rows] = data;
  const headers = first.map((header) => searchKey(header).trim());
  const contacts: ReadContact[] = [];
  let skipped = 0;
  for (const row of rows) {
    const input = inputOf(draftOf(headers, row));
    if (input) contacts.push({ input });
    else skipped++;
  }
  return { contacts, skipped };
}
