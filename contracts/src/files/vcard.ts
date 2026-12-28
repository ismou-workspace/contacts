import ICAL from 'ical.js';
import {
  CONTACT_DATE_TYPES,
  CONTACT_RELATION_TYPES,
  type Contact,
  type ContactEmailType,
  type ContactPhoneType,
  contactFullName,
} from '../contact.type.ts';
import {
  type Draft,
  emptyDraft,
  hasAddress,
  inputOf,
  partialDate,
  type ReadContact,
  type ReadContacts,
} from './read-contact.ts';
import { appleLabel, PHONE_TYPE_PARAMS, readLabel } from './vcard-kinds.ts';

/*
 * vCard: written as 3.0, the version every phone and mail program reads; 2.1, 3.0 and 4.0 are
 * read. Nothing is ever fetched for a file: a photo given by URL is ignored.
 */

export interface VcardContact {
  id: string;
  contact: Contact;
  photo?: { type: string; base64: string };
}

/** The year phones give a birthday whose year is unknown. */
const OMITTED_YEAR = '1604';

type Params = Record<string, string | string[]>;
type Property = [string, Params, string, ...unknown[]];

/** Control characters but the line feed would break a line of the file. */
const clean = (value: string) =>
  // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what it removes.
  value.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '');

const inline = (value: string) => clean(value).replaceAll('\n', ' ');

function propertiesOf({ id, contact, photo }: VcardContact): Property[] {
  const properties: Property[] = [['version', {}, 'text', '3.0']];
  const add = (
    name: string,
    value: string | string[] | null,
    params: Record<string, string | string[]> = {},
    type = 'text',
  ) => {
    if (value === null || (typeof value === 'string' && value === '')) return;
    const written = Array.isArray(value)
      ? value.map(clean)
      : type === 'text'
        ? clean(value)
        : inline(value);
    properties.push([name, params, type, written]);
  };
  let group = 0;
  /** A line, with a grouped `X-ABLabel` when `TYPE` can't say its kind. */
  const labelled = (
    name: string,
    value: string | string[],
    label: string | null,
    params: Record<string, string | string[]> = {},
    type = 'text',
  ) => {
    if (label === null) return add(name, value, params, type);
    group++;
    add(name, value, { ...params, group: `item${group}` }, type);
    add('x-ablabel', label, { group: `item${group}` });
  };
  /** The label of a kind of an email, an address or a website: `TYPE` says the others. */
  const own = (type: string, label: string | null) =>
    type === 'custom' ? (label ?? '') : type === 'holiday' ? appleLabel(type) : null;
  const typed = (type: string): Params =>
    type === 'custom' || type === 'holiday' ? {} : { type: type.toUpperCase() };

  add('uid', `${id}@ismou`);
  add('fn', contactFullName(contact) || contact.firstName);
  properties.push([
    'n',
    {},
    'text',
    [
      contact.lastName,
      contact.firstName,
      contact.middleName ?? '',
      contact.prefix ?? '',
      contact.suffix ?? '',
    ].map(clean),
  ]);
  add('nickname', contact.nickname);
  add('x-phonetic-first-name', contact.phoneticFirstName);
  add('x-phonetic-middle-name', contact.phoneticMiddleName);
  add('x-phonetic-last-name', contact.phoneticLastName);
  for (const { address, type, label } of contact.emails) {
    labelled('email', address, own(type, label), typed(type === 'mobile' ? 'cell' : type));
  }
  for (const { number, type, label } of contact.phones) {
    const params: Params = type === 'custom' ? {} : { type: [...PHONE_TYPE_PARAMS[type]] };
    labelled('tel', number, own(type, label), params, 'phone-number');
  }
  for (const address of contact.addresses) {
    const value = [
      address.poBox,
      address.neighborhood,
      address.street,
      address.city,
      address.region,
      address.postalCode,
      address.country,
    ].map((part) => part ?? '');
    labelled('adr', value, own(address.type, address.label), typed(address.type));
  }
  if (contact.company || contact.department) {
    add('org', [contact.company ?? '', contact.department ?? '']);
  }
  add('title', contact.jobTitle);
  const date = (name: string, value: string, label: string | null) => {
    const yearless = value.startsWith('--');
    labelled(
      name,
      yearless ? `${OMITTED_YEAR}-${value.slice(2)}` : value,
      label,
      (yearless ? { 'x-apple-omit-year': OMITTED_YEAR } : {}) as Params,
      'unknown',
    );
  };
  if (contact.birthday) date('bday', contact.birthday, null);
  for (const { date: value, type, label } of contact.dates) {
    date('x-abdate', value, type === 'custom' ? (label ?? '') : appleLabel(type));
  }
  for (const { url, type, label } of contact.websites) {
    labelled('url', url, own(type, label), typed(type), 'uri');
  }
  for (const { name, type, label } of contact.relations) {
    labelled('x-abrelatednames', name, type === 'custom' ? (label ?? '') : appleLabel(type));
  }
  add('note', contact.note);
  if (photo) {
    const kind = photo.type.slice(photo.type.indexOf('/') + 1).toUpperCase();
    add('photo', photo.base64, { encoding: 'b', type: kind }, 'unknown');
  }
  return properties;
}

/** The cards of contacts, one after the other. */
export function vcardOf(contacts: readonly VcardContact[]): string {
  return contacts
    .map((card) => {
      const written = ICAL.stringify(['vcard', propertiesOf(card), []] as unknown as unknown[]);
      // The value types named to have the text escaped, or left alone, are not vCard 3.0's.
      return `${written.replace(/^([^:\r\n]*?);VALUE=(?:TEXT|UNKNOWN)(?=[;:])/gm, '$1')}\r\n`;
    })
    .join('');
}

// Reading --------------------------------------------------------------------------------------

/** The values only read as written: `ical.js` would refuse a whole card for one it can't parse. */
const RAW_VALUES: Record<string, string> = {
  BDAY: 'X-RAW-BDAY',
  PHOTO: 'X-RAW-PHOTO',
  'X-ABDATE': 'X-RAW-ABDATE',
};
/** Their values hold parts separated by `;`. */
const STRUCTURED = ['N', 'ADR', 'ORG'];

const escapeText = (value: string) =>
  clean(value)
    .replace(/[\\;,]/g, '\\$&')
    .replaceAll('\n', '\\n');

const unescapeText = (value: string) =>
  value.replace(/\\([\\;,nN])/g, (_, character) =>
    character === 'n' || character === 'N' ? '\n' : character,
  );

function decodeQuotedPrintable(value: string, charset: string): string {
  const bytes: number[] = [];
  for (let index = 0; index < value.length; index++) {
    const hex = value[index] === '=' ? value.slice(index + 1, index + 3) : '';
    if (/^[0-9a-f]{2}$/i.test(hex)) {
      bytes.push(Number.parseInt(hex, 16));
      index += 2;
    } else bytes.push(...new TextEncoder().encode(value[index] ?? ''));
  }
  try {
    return new TextDecoder(charset).decode(new Uint8Array(bytes));
  } catch {
    return new TextDecoder().decode(new Uint8Array(bytes));
  }
}

/**
 * A card's lines as `ical.js` takes them: unfolded, the bare parameters of 2.1 named, its
 * quoted-printable values decoded, and the whole said to be 3.0.
 */
function normalized(card: string): string {
  const lines: string[] = [];
  let soft = false;
  for (const line of card.replace(/\r\n?/g, '\n').split('\n')) {
    const last = lines.length - 1;
    // A soft line break of quoted-printable, else a folded line.
    if (soft) {
      lines[last] = `${lines[last]?.slice(0, -1)}${line}`;
    } else if (/^[ \t]/.test(line) && last >= 0) {
      lines[last] += line.slice(1);
    } else lines.push(line);
    const current = lines.at(-1) ?? '';
    soft = /^[^:]*QUOTED-PRINTABLE[^:]*:/i.test(current) && current.endsWith('=');
  }
  const version = lines
    .find((line) => /^VERSION:/i.test(line))
    ?.slice(8)
    .trim();
  const old = version === '2.1';
  return lines
    .filter((line) => line.trim() !== '' && !/^VERSION:/i.test(line))
    .flatMap((line) => {
      const match = /^((?:[^:"]|"[^"]*")*):(.*)$/.exec(line);
      if (!match) return [];
      const [, head = '', raw = ''] = match;
      const [name = '', ...params] = head.split(';');
      const bare = name.slice(name.indexOf('.') + 1).toUpperCase();
      let encoded = false;
      let charset = 'utf-8';
      const named = params.flatMap((param) => {
        const [key = '', value] = param.split('=');
        const word = (value ?? key).toUpperCase();
        if (word === 'QUOTED-PRINTABLE') {
          encoded = true;
          return [];
        }
        if (key.toUpperCase() === 'CHARSET') {
          charset = value ?? charset;
          return [];
        }
        if (word === 'BASE64') return ['ENCODING=b'];
        return [value === undefined ? `TYPE=${key}` : param];
      });
      let value = raw;
      if (encoded) {
        const decode = (part: string) => escapeText(decodeQuotedPrintable(part, charset));
        value = STRUCTURED.includes(bare) ? raw.split(';').map(decode).join(';') : decode(raw);
      } else if (old && !RAW_VALUES[bare]) {
        value = raw.replace(/(?<!\\),/g, '\\,');
      }
      const written = RAW_VALUES[bare]
        ? name.replace(new RegExp(`${bare}$`, 'i'), RAW_VALUES[bare])
        : name;
      return [`${[written, ...named].join(';')}:${value}`];
    })
    .join('\r\n')
    .replace(/^BEGIN:VCARD/i, 'BEGIN:VCARD\r\nVERSION:3.0');
}

/** One property of a card: its name, its parameters, its text and its group's label. */
interface Line {
  name: string;
  types: string[];
  group: string | undefined;
  omitsYear: boolean;
  /** The parts of a structured value; one for the others. */
  parts: string[];
  text: string;
}

function linesOf(card: string): Line[] {
  const [, properties] = ICAL.parse(normalized(card)) as unknown as [string, Property[]];
  return properties.map(([name, params, type, ...values]) => {
    const read = (value: unknown) =>
      type === 'unknown' && !name.startsWith('x-raw-')
        ? unescapeText(String(value))
        : String(value);
    const first = values[0];
    const parts =
      values.length === 1 && Array.isArray(first)
        ? first.map((part) => (Array.isArray(part) ? part.map(read).join(', ') : read(part)))
        : [values.map(read).join(', ')];
    const types = [params.type ?? []].flat().flatMap((kind) => kind.toLowerCase().split(','));
    return {
      name,
      types,
      group: typeof params.group === 'string' ? params.group.toLowerCase() : undefined,
      omitsYear: params['x-apple-omit-year'] !== undefined,
      parts,
      text: parts.join(';'),
    };
  });
}

function emailType(types: readonly string[]): ContactEmailType {
  if (types.includes('cell')) return 'mobile';
  if (types.includes('home')) return 'home';
  return types.includes('work') ? 'work' : 'other';
}

function phoneType(types: readonly string[]): ContactPhoneType {
  const [home, work] = [types.includes('home'), types.includes('work')];
  if (types.includes('fax')) return work ? 'workFax' : home ? 'homeFax' : 'other';
  if (types.includes('cell')) return work ? 'workMobile' : 'mobile';
  if (types.includes('main')) return 'main';
  if (types.includes('pager')) return 'pager';
  return home ? 'home' : work ? 'work' : 'other';
}

const DATE = /^\s*(\d{4}|--)-?(\d{2})-?(\d{2})/;

function dateOf({ text, omitsYear }: Line): string | null {
  const [, year, month = '', day = ''] = DATE.exec(text) ?? [];
  if (!year) return null;
  return partialDate(year === '--' || omitsYear ? null : year, month, day);
}

const PHOTO_TYPES = ['jpeg', 'png', 'gif', 'webp'];

/** A photo held by the file itself; one given by address is left where it is. */
function photoOf({ text, types }: Line): ReadContact['photo'] {
  const data = /^data:image\/([a-z]+);base64,(.*)$/is.exec(text);
  if (!data && /^[a-z][a-z0-9+.-]*:/i.test(text)) return undefined;
  const base64 = (data?.[2] ?? text).replace(/\s/g, '');
  const named = data?.[1] ?? types.find((type) => type !== 'base64') ?? 'jpeg';
  const kind = named.toLowerCase().replace('jpg', 'jpeg');
  if (!PHOTO_TYPES.includes(kind) || !/^[a-z0-9+/]+=*$/i.test(base64)) return undefined;
  try {
    const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
    return { type: `image/${kind}`, bytes };
  } catch {
    return undefined;
  }
}

function draftOf(lines: readonly Line[]): { draft: Draft; photo: ReadContact['photo'] } {
  const draft = emptyDraft();
  let photo: ReadContact['photo'];
  const labels = new Map(
    lines
      .filter((line) => line.name === 'x-ablabel' && line.group)
      .map((line) => [line.group, line.text]),
  );
  /** The kind of a line: its group's label when it has one, else what `TYPE` says. */
  const kind = <Kind extends string>(line: Line, kinds: readonly Kind[], typed: Kind) => {
    const label = line.group ? labels.get(line.group) : undefined;
    return label ? readLabel(label, kinds) : { type: typed, label: null };
  };
  for (const line of lines) {
    const { name, parts, text, types } = line;
    const part = (index: number) => parts[index]?.trim() ?? '';
    switch (name) {
      case 'n':
        draft.lastName = part(0);
        draft.firstName = part(1);
        draft.middleName = part(2);
        draft.prefix = part(3);
        draft.suffix = part(4);
        break;
      case 'fn':
        draft.wholeName = text;
        break;
      case 'nickname':
        draft.nickname = text;
        break;
      case 'x-phonetic-first-name':
        draft.phoneticFirstName = text;
        break;
      case 'x-phonetic-middle-name':
        draft.phoneticMiddleName = text;
        break;
      case 'x-phonetic-last-name':
        draft.phoneticLastName = text;
        break;
      case 'email':
        draft.emails.push({
          address: text,
          ...kind(line, ['home', 'work', 'mobile', 'other'], emailType(types)),
        });
        break;
      case 'tel':
        draft.phones.push({
          number: text.replace(/^tel:/i, ''),
          ...kind(
            line,
            Object.keys(PHONE_TYPE_PARAMS) as (keyof typeof PHONE_TYPE_PARAMS)[],
            phoneType(types),
          ),
        });
        break;
      case 'adr': {
        const type = types.includes('home') ? 'home' : types.includes('work') ? 'work' : 'other';
        const address = {
          poBox: part(0),
          neighborhood: part(1),
          street: part(2),
          city: part(3),
          region: part(4),
          postalCode: part(5),
          country: part(6),
          ...kind(line, ['home', 'work', 'holiday', 'other'], type),
        };
        if (hasAddress(address)) draft.addresses.push(address);
        break;
      }
      case 'org':
        draft.company = part(0);
        draft.department = part(1);
        break;
      case 'title':
        draft.jobTitle = text;
        break;
      case 'x-raw-bday':
        draft.birthday = dateOf(line);
        break;
      case 'x-raw-abdate': {
        const date = dateOf(line);
        if (date) draft.dates.push({ date, ...kind(line, CONTACT_DATE_TYPES, 'other') });
        break;
      }
      case 'url': {
        const known = (['homepage', 'blog', 'profile', 'home', 'work'] as const).find((type) =>
          types.includes(type),
        );
        draft.websites.push({
          url: text,
          ...kind(line, ['homepage', 'blog', 'profile', 'home', 'work', 'other'], known ?? 'other'),
        });
        break;
      }
      case 'x-abrelatednames':
        draft.relations.push({ name: text, ...kind(line, CONTACT_RELATION_TYPES, 'custom') });
        break;
      case 'note':
        draft.note = draft.note ? `${draft.note}\n\n${text}` : text;
        break;
      case 'x-raw-photo':
        photo = photoOf(line);
        break;
    }
  }
  return { draft, photo };
}

/** The contacts of a `.vcf` file. A card that can't be read, or names nobody, is counted. */
export function readVcards(text: string): ReadContacts {
  const contacts: ReadContact[] = [];
  let skipped = 0;
  for (const [card] of text.matchAll(/^BEGIN:VCARD[\s\S]*?^END:VCARD/gim)) {
    try {
      const { draft, photo } = draftOf(linesOf(card));
      const input = inputOf(draft);
      if (input) contacts.push({ input, ...(photo && { photo }) });
      else skipped++;
    } catch {
      skipped++;
    }
  }
  return { contacts, skipped };
}
