import type { Contact } from '@ismou-workspace/contacts-contracts';
import type { ContactSort } from '@ismou-workspace/contacts-contracts/api';

/** How lists name a contact: first and last name. */
export function contactDisplayName({
  firstName,
  lastName,
}: Pick<Contact, 'firstName' | 'lastName'>): string {
  return `${firstName} ${lastName}`.trim();
}

/** What a contact files under: its names in the order chosen. */
export function contactSortName(
  { firstName, lastName }: Pick<Contact, 'firstName' | 'lastName'>,
  sort: ContactSort,
): string {
  const names = sort === 'last-name' ? [lastName, firstName] : [firstName, lastName];
  return names.filter(Boolean).join(' ');
}

/** Every part of the name, as its page titles it ("Dr Grace Brewster Hopper"). */
export function contactFullName({
  prefix,
  firstName,
  middleName,
  lastName,
  suffix,
}: Pick<Contact, 'prefix' | 'firstName' | 'middleName' | 'lastName' | 'suffix'>): string {
  return [prefix, firstName, middleName, lastName, suffix].filter(Boolean).join(' ');
}
