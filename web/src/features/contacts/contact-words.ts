import type { Contact, ContactAddress } from '@ismou-workspace/contacts-contracts';
import type { useMessages } from '../../translations';
import { contactDisplayName } from './contact-display-name';

type Words = ReturnType<typeof useMessages>;

/** A value's kind in words: the person's own for `custom`. */
export function kindWords(
  words: Readonly<Record<string, string>>,
  { type, label }: { type: string; label?: string | null },
): string {
  return (type === 'custom' && label) || words[type] || type;
}

/** "PO box, neighbourhood, street, 75001 Paris, region, country". */
export function addressLine({
  poBox,
  neighborhood,
  street,
  postalCode,
  city,
  region,
  country,
}: Omit<ContactAddress, 'type' | 'label'>): string {
  return [
    poBox,
    neighborhood,
    street,
    [postalCode, city].filter(Boolean).join(' '),
    region,
    country,
  ]
    .filter(Boolean)
    .join(', ');
}

/** "3 November 1950", or "3 November" without a year. */
export function dateWords(value: string, locale: string): string {
  const withoutYear = value.startsWith('--');
  const date = new Date(`${withoutYear ? `2000${value.slice(1)}` : value}T00:00:00Z`);
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'long',
    ...(!withoutYear && { year: 'numeric' }),
    timeZone: 'UTC',
  }).format(date);
}

/** The line under a name: the first of its note, company, address, email, phone. */
export function contactLine(contact: Contact): string | undefined {
  const [address] = contact.addresses;
  const company = contact.company !== contactDisplayName(contact) ? contact.company : null;
  return (
    contact.note?.split('\n')[0] ||
    company ||
    (address && addressLine(address)) ||
    contact.emails[0]?.address ||
    contact.phones[0]?.number
  );
}

/** "Carpenter, Tom’s Workshop". */
export function workWords(contact: Contact, separator = ', '): string {
  const company = contact.company !== contactDisplayName(contact) ? contact.company : null;
  return [contact.jobTitle, contact.department, company].filter(Boolean).join(separator);
}

/** A share's level on a contact, in words. */
export function levelWords(t: Words, permissions: readonly string[]): string {
  if (permissions.includes('share') && permissions.includes('write')) return t.list.canManage;
  return permissions.includes('write') ? t.list.canEdit : t.list.canView;
}
