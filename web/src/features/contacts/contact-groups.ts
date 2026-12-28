import { contactSearchRank, searchKey, searchWords } from '@ismou-workspace/contacts-contracts';
import type { Label } from '@ismou-workspace/contacts-contracts/api';
import { type ContactEntity, isContact } from './contact-entity';

/** Contacts added within these days are "recently added". */
export const RECENT_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole days since the entity was made; none without a date. */
function age({ createdAt }: Pick<ContactEntity, 'createdAt'>, now: Date): number | undefined {
  if (!createdAt) return undefined;
  const day = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.round((day(now).getTime() - day(new Date(createdAt)).getTime()) / DAY_MS);
}

export function isRecent(contact: Pick<ContactEntity, 'createdAt'>, now = new Date()): boolean {
  const days = age(contact, now);
  return days !== undefined && days <= RECENT_DAYS;
}

export const RECENCY = ['today', 'thisWeek', 'thisMonth', 'earlier'] as const;
export type Recency = (typeof RECENCY)[number];

export function recencyOf(contact: Pick<ContactEntity, 'createdAt'>, now = new Date()): Recency {
  const days = age(contact, now);
  if (days === undefined || days > RECENT_DAYS) return 'earlier';
  if (days <= 0) return 'today';
  return days < 7 ? 'thisWeek' : 'thisMonth';
}

/** Newest first; a contact without a date is the oldest. */
export const byNewest = (a: ContactEntity, b: ContactEntity) =>
  (b.createdAt ?? '').localeCompare(a.createdAt ?? '');

/** The contacts by recency, newest first, the empty parts left out. */
export function byRecency(contacts: readonly ContactEntity[], now = new Date()) {
  const sorted = [...contacts].sort(byNewest);
  return RECENCY.map((id) => ({
    id,
    contacts: sorted.filter((contact) => recencyOf(contact, now) === id),
  })).filter((group) => group.contacts.length > 0);
}

/** The contacts by company, in the language's order, those of none last (`company: null`). */
export function byCompany(contacts: readonly ContactEntity[], locale: string) {
  const collator = new Intl.Collator(locale, { sensitivity: 'base' });
  const groups = new Map<string, { company: string | null; contacts: ContactEntity[] }>();
  for (const contact of contacts) {
    const company = contact.data.company?.trim() || null;
    const key = company ? searchKey(company) : '';
    const group = groups.get(key);
    if (group) group.contacts.push(contact);
    else groups.set(key, { company, contacts: [contact] });
  }
  return [...groups.values()]
    .map((group) => ({
      ...group,
      contacts: group.contacts.sort((a, b) => collator.compare(a.data.fullName, b.data.fullName)),
    }))
    .sort(
      (a, b) =>
        Number(a.company === null) - Number(b.company === null) ||
        collator.compare(a.company ?? '', b.company ?? ''),
    );
}

export function holds(label: Label, contact: Pick<ContactEntity, 'providerId' | 'ownerId' | 'id'>) {
  return label.members.some((member) => isContact(contact, member));
}

/** The labels a contact carries, in the labels' order. */
export function labelsOf(
  labels: readonly Label[],
  contact: Pick<ContactEntity, 'providerId' | 'ownerId' | 'id'>,
): Label[] {
  return labels.filter((label) => holds(label, contact));
}

/** Whether the search finds the contact: in what it says, or in a label it carries. */
export function matches(contact: ContactEntity, search: string, labels: readonly Label[]): boolean {
  const words = searchWords(search);
  if (words.length === 0) return true;
  if (contactSearchRank(contact.data, search) !== undefined) return true;
  const names = labelsOf(labels, contact).map((label) => searchKey(label.name));
  return words.every((word) => names.some((name) => name.includes(word)));
}
