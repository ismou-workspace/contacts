import {
  CONTACT_LIMITS,
  type Contact,
  type ContactAddress,
  type ContactInput,
  type ContactPatch,
  contactInputOf,
} from '@ismou-workspace/contacts-contracts';
import { z } from 'zod';
import type { AddressValue } from '../person/address-dialog';
import { addressValue } from '../person/address-dialog';
import type { DateValue } from '../person/date-dialog';
import { type ListValue, TEXT_LISTS, type TextList } from '../person/list-edits';

/** A line of the form's contact details. `id` keeps its field across removals. */
export type Row = { id: string } & (
  | { list: TextList; value: string; type: string; label: string }
  | { list: 'addresses'; address: AddressValue }
  | { list: 'dates'; date: DateValue }
);

export const TEXT_FIELDS = [
  'prefix',
  'firstName',
  'middleName',
  'lastName',
  'suffix',
  'nickname',
  'phoneticFirstName',
  'phoneticMiddleName',
  'phoneticLastName',
  'company',
  'department',
  'jobTitle',
  'note',
] as const;

export type TextFieldName = (typeof TEXT_FIELDS)[number];

export type FormValues = Record<TextFieldName, string> & { rows: Row[] };

/** The longest each text may be. */
export const FIELD_LIMITS: Record<TextFieldName, number> = {
  prefix: CONTACT_LIMITS.prefix,
  firstName: CONTACT_LIMITS.firstName,
  middleName: CONTACT_LIMITS.middleName,
  lastName: CONTACT_LIMITS.lastName,
  suffix: CONTACT_LIMITS.suffix,
  nickname: CONTACT_LIMITS.nickname,
  phoneticFirstName: CONTACT_LIMITS.phoneticName,
  phoneticMiddleName: CONTACT_LIMITS.phoneticName,
  phoneticLastName: CONTACT_LIMITS.phoneticName,
  company: CONTACT_LIMITS.company,
  department: CONTACT_LIMITS.department,
  jobTitle: CONTACT_LIMITS.jobTitle,
  note: CONTACT_LIMITS.note,
};

let counter = 0;
export const rowId = () => `row-${++counter}`;

export const textRow = (list: TextList, value = '', type?: string, label = ''): Row => ({
  id: rowId(),
  list,
  value,
  type: type ?? TEXT_LISTS[list].first,
  label,
});

/** The form of a contact, or of a new one: a mobile and a personal email to start with. */
export function formValuesOf(
  contact?: Contact,
  prefill: { firstName?: string; lastName?: string; email?: string; phone?: string } = {},
): FormValues {
  const texts = Object.fromEntries(
    TEXT_FIELDS.map((name) => [name, contact?.[name] ?? '']),
  ) as Record<TextFieldName, string>;
  if (!contact) {
    return {
      ...texts,
      firstName: prefill.firstName ?? '',
      lastName: prefill.lastName ?? '',
      rows: [textRow('phones', prefill.phone), textRow('emails', prefill.email)],
    };
  }
  const rows: Row[] = [];
  for (const phone of contact.phones) {
    rows.push(textRow('phones', phone.number, phone.type, phone.label ?? ''));
  }
  for (const email of contact.emails) {
    rows.push(textRow('emails', email.address, email.type, email.label ?? ''));
  }
  for (const address of contact.addresses) {
    rows.push({ id: rowId(), list: 'addresses', address: addressValue(address) });
  }
  if (contact.birthday) {
    rows.push({
      id: rowId(),
      list: 'dates',
      date: { date: contact.birthday, type: 'birthday', label: null },
    });
  }
  for (const date of contact.dates) rows.push({ id: rowId(), list: 'dates', date });
  for (const website of contact.websites) {
    rows.push(textRow('websites', website.url, website.type, website.label ?? ''));
  }
  for (const relation of contact.relations) {
    rows.push(textRow('relations', relation.name, relation.type, relation.label ?? ''));
  }
  return { ...texts, rows };
}

export type FormProblem = 'firstName' | 'length' | 'email' | 'phone';

/** What is wrong, by field name or row id. */
export function formProblems(values: FormValues) {
  const problems = new Map<string, { problem: FormProblem; max: number }>();
  if (!values.firstName.trim()) problems.set('firstName', { problem: 'firstName', max: 0 });
  for (const name of TEXT_FIELDS) {
    const max = FIELD_LIMITS[name];
    if (values[name].trim().length > max) problems.set(name, { problem: 'length', max });
  }
  for (const row of values.rows) {
    if (row.list === 'addresses' || row.list === 'dates') continue;
    const value = row.value.trim();
    if (!value) continue;
    const { max } = TEXT_LISTS[row.list];
    if (value.length > max) problems.set(row.id, { problem: 'length', max });
    else if (row.list === 'emails' && !z.email().safeParse(value).success) {
      problems.set(row.id, { problem: 'email', max });
    } else if (row.list === 'phones' && !/\d/.test(value)) {
      problems.set(row.id, { problem: 'phone', max });
    }
  }
  return problems;
}

/** The whole contact the form holds; empty lines are dropped. */
export function inputOf(values: FormValues): ContactInput {
  const listed = (list: TextList) =>
    values.rows.flatMap((row) => {
      if (row.list !== list || !('value' in row) || !row.value.trim()) return [];
      const label = row.label.trim();
      const type = row.type === 'custom' && !label ? 'other' : row.type;
      return [
        {
          [TEXT_LISTS[list].key]: row.value.trim(),
          type,
          label: type === 'custom' ? label : null,
        } as ListValue,
      ];
    });
  const addresses = values.rows.flatMap((row) => {
    if (row.list !== 'addresses') return [];
    const { type, label, ...parts } = row.address;
    const written = Object.fromEntries(
      Object.entries(parts).map(([key, value]) => [key, value.trim() || null]),
    ) as Omit<ContactAddress, 'type' | 'label'>;
    return [{ ...written, type, label: type === 'custom' ? label : null }];
  });
  const dates = values.rows.flatMap((row) => (row.list === 'dates' ? [row.date] : []));
  const birthday = dates.find((date) => date.type === 'birthday');
  return {
    ...(Object.fromEntries(
      TEXT_FIELDS.map((name) => [name, values[name].trim() || null]),
    ) as Record<TextFieldName, string | null>),
    firstName: values.firstName.trim(),
    lastName: values.lastName.trim(),
    phones: listed('phones'),
    emails: listed('emails'),
    addresses,
    birthday: birthday?.date ?? null,
    dates: dates.flatMap(({ date, type, label }) =>
      type === 'birthday' ? [] : [{ date, type, label }],
    ),
    websites: listed('websites'),
    relations: listed('relations'),
  } as ContactInput;
}

/** Only what differs from the contact: two people editing two lines don't erase each other. */
export function patchFrom(contact: Contact, input: ContactInput): ContactPatch {
  const before = contactInputOf(contact) as Record<string, unknown>;
  return Object.fromEntries(
    Object.entries(input).filter(
      ([key, value]) => JSON.stringify(value) !== JSON.stringify(before[key]),
    ),
  ) as ContactPatch;
}
