import {
  CONTACT_ADDRESS_TYPES,
  CONTACT_DATE_TYPES,
  CONTACT_EMAIL_TYPES,
  CONTACT_LIMITS,
  CONTACT_PHONE_TYPES,
  CONTACT_RELATION_TYPES,
  CONTACT_WEBSITE_TYPES,
  type ContactPatch,
} from '@ismou-workspace/contacts-contracts';
import type { Choice } from '@ismou-workspace/ui';
import { z } from 'zod';
import type { useMessages } from '../../translations';

type Words = ReturnType<typeof useMessages>;

/** The lists whose values are one line of text, corrected in place. */
export const TEXT_LISTS = {
  phones: {
    key: 'number',
    kinds: CONTACT_PHONE_TYPES,
    words: (t: Words) => t.kinds.phones,
    title: (t: Words) => t.kinds.phone,
    input: 'tel',
    max: CONTACT_LIMITS.phone,
    first: 'mobile',
  },
  emails: {
    key: 'address',
    kinds: CONTACT_EMAIL_TYPES,
    words: (t: Words) => t.kinds.emails,
    title: (t: Words) => t.kinds.email,
    input: 'email',
    max: CONTACT_LIMITS.email,
    first: 'home',
  },
  websites: {
    key: 'url',
    kinds: CONTACT_WEBSITE_TYPES,
    words: (t: Words) => t.kinds.websites,
    title: (t: Words) => t.kinds.website,
    input: 'url',
    max: CONTACT_LIMITS.url,
    first: 'homepage',
  },
  relations: {
    key: 'name',
    kinds: CONTACT_RELATION_TYPES,
    words: (t: Words) => t.kinds.relations,
    title: (t: Words) => t.kinds.relation,
    input: 'text',
    max: CONTACT_LIMITS.relationName,
    first: 'friend',
  },
} as const;

export type TextList = keyof typeof TEXT_LISTS;

/** A value of a text list, read by its key. */
export type ListValue = { type: string; label: string | null } & Record<string, string | null>;

export const OTHER_LISTS = {
  addresses: { kinds: CONTACT_ADDRESS_TYPES },
  dates: { kinds: CONTACT_DATE_TYPES },
} as const;

/** The kinds of a list as the pill offers them: the person's own words last. */
export function kindChoices<K extends string>(
  kinds: readonly K[],
  words: Readonly<Record<string, string>>,
  custom: string,
): Choice<K>[] {
  return kinds.map((value) => ({
    value,
    label: value === 'custom' ? custom : (words[value] ?? value),
  }));
}

/** What is wrong with a value of a text list, in words. */
export function problemWith(t: Words, list: TextList, value: string): string | undefined {
  const { max } = TEXT_LISTS[list];
  if (value.length > max) return t.errors.length(max);
  if (list === 'emails' && !z.email().safeParse(value).success) return t.errors.email;
  if (list === 'phones' && !/\d/.test(value)) return t.errors.phone;
  return undefined;
}

/** The list with one value changed, added (`index` -1) or taken away (`next` undefined). */
export function changed<T>(list: readonly T[], index: number, next: T | undefined): T[] {
  if (next === undefined) return list.filter((_, at) => at !== index);
  return index < 0 ? [...list, next] : list.map((one, at) => (at === index ? next : one));
}

export const patchOf = (list: string, values: unknown) => ({ [list]: values }) as ContactPatch;
