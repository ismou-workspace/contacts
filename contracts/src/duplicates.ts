import {
  CONTACT_LIMITS,
  CONTACT_LIST_MAX,
  type Contact,
  type ContactInput,
  contactInputOf,
} from './contact.type.ts';

/* Finding contacts written twice, and making one of two without losing anything. */

/** `key` is the caller's: what names the contact where it comes from. */
export interface DuplicateCandidate {
  key: string;
  contact: Contact;
}

export interface DuplicatePair {
  first: string;
  second: string;
  reason: 'phone' | 'email';
}

/** A value carried by more contacts than this says nothing: a switchboard. */
const SHARED_BY_MANY = 5;

/** What two numbers are compared by: their last nine digits; `null` under six. */
export function phoneKey(number: string): string | null {
  const digits = number.replace(/\D/g, '');
  return digits.length < 6 ? null : digits.slice(-9);
}

/** Pairs sharing an address or a phone, one for two contacts, `email` winning. */
export function findDuplicates(candidates: readonly DuplicateCandidate[]): DuplicatePair[] {
  const pairs = new Map<string, DuplicatePair>();
  const match = (reason: DuplicatePair['reason'], valuesOf: (contact: Contact) => string[]) => {
    const carriers = new Map<string, number[]>();
    candidates.forEach(({ contact }, index) => {
      for (const value of new Set(valuesOf(contact))) {
        const known = carriers.get(value);
        if (known) known.push(index);
        else carriers.set(value, [index]);
      }
    });
    for (const indexes of carriers.values()) {
      if (indexes.length > SHARED_BY_MANY) continue;
      for (const [position, i] of indexes.entries()) {
        for (const j of indexes.slice(position + 1)) {
          const first = candidates[i]?.key;
          const second = candidates[j]?.key;
          if (first === undefined || second === undefined) continue;
          const id = `${i}:${j}`;
          if (!pairs.has(id)) pairs.set(id, { first, second, reason });
        }
      }
    }
  };
  match('email', (contact) => contact.emails.map(({ address }) => address.toLowerCase()));
  match('phone', (contact) => contact.phones.flatMap(({ number }) => phoneKey(number) ?? []));
  return [...pairs.values()];
}

/** `first`, then what of `second` it lacks, as `keyOf` compares them. */
function joined<Item>(
  first: readonly Item[],
  second: readonly Item[],
  keyOf: (item: Item) => string,
): Item[] {
  const known = new Set(first.map(keyOf));
  const added = second.filter((item) => {
    const key = keyOf(item);
    if (known.has(key)) return false;
    known.add(key);
    return true;
  });
  return [...first, ...added];
}

const lower = (...values: (string | null)[]) =>
  values.map((value) => (value ?? '').trim().toLowerCase()).join('\n');

/**
 * The survivor's fields once merged with another's: its single values win, an empty one takes the
 * other's, lists are joined without repeats, two different notes follow each other. `complete` is
 * false when a list or a text didn't fit: the merge is then to be refused, the input being cut.
 */
export function mergeContacts(
  survivor: Contact,
  other: Contact,
): { input: ContactInput; complete: boolean } {
  let complete = true;
  const list = <Item>(
    first: readonly Item[],
    second: readonly Item[],
    keyOf: (item: Item) => string,
  ) => {
    const all = joined(first, second, keyOf);
    if (all.length > CONTACT_LIST_MAX) complete = false;
    return all.slice(0, CONTACT_LIST_MAX);
  };
  const notes = joined(
    survivor.note ? [survivor.note] : [],
    other.note ? [other.note] : [],
    (note) => note.trim(),
  ).join('\n\n');
  if (notes.length > CONTACT_LIMITS.note) complete = false;
  const input: ContactInput = {
    ...contactInputOf(survivor),
    firstName: survivor.firstName || other.firstName,
    lastName: survivor.lastName || other.lastName,
    prefix: survivor.prefix || other.prefix,
    middleName: survivor.middleName || other.middleName,
    suffix: survivor.suffix || other.suffix,
    nickname: survivor.nickname || other.nickname,
    phoneticFirstName: survivor.phoneticFirstName || other.phoneticFirstName,
    phoneticMiddleName: survivor.phoneticMiddleName || other.phoneticMiddleName,
    phoneticLastName: survivor.phoneticLastName || other.phoneticLastName,
    company: survivor.company || other.company,
    department: survivor.department || other.department,
    jobTitle: survivor.jobTitle || other.jobTitle,
    birthday: survivor.birthday || other.birthday,
    emails: list(survivor.emails, other.emails, ({ address }) => address.toLowerCase()),
    phones: list(
      survivor.phones,
      other.phones,
      ({ number }) => phoneKey(number) ?? number.replace(/\s/g, ''),
    ),
    addresses: list(survivor.addresses, other.addresses, (address) =>
      lower(
        address.street,
        address.poBox,
        address.neighborhood,
        address.city,
        address.region,
        address.postalCode,
        address.country,
      ),
    ),
    websites: list(survivor.websites, other.websites, ({ url }) =>
      url.toLowerCase().replace(/\/+$/, ''),
    ),
    dates: list(survivor.dates, other.dates, ({ date, type, label }) => lower(date, type, label)),
    relations: list(survivor.relations, other.relations, ({ name, type, label }) =>
      lower(name, type, label),
    ),
    note: notes.slice(0, CONTACT_LIMITS.note) || null,
  };
  return { input, complete };
}
