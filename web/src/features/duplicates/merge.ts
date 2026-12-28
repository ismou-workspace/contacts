import { type EntitySource, isHomeSource } from '@ismou-workspace/app-react';
import type { ContactEntity } from '../contacts/contact-entity';
import type { ContactAbilities } from '../contacts/use-contact-abilities';

/**
 * Which of two is kept: the one the reader can write; then the one with a real photo; then the
 * one of this app; then the older. `null`: neither way works.
 */
export function survivorOf(
  [first, second]: readonly [ContactEntity, ContactEntity],
  abilities: (contact: ContactEntity) => Pick<ContactAbilities, 'edit' | 'remove'>,
  sources: readonly EntitySource[] = [],
): { survivor: ContactEntity; other: ContactEntity } | null {
  const usable = (kept: ContactEntity, gone: ContactEntity) =>
    abilities(kept).edit && ['trash', 'delete'].includes(abilities(gone).remove ?? '');
  const home = (contact: ContactEntity) =>
    contact.providerId === 'contacts' ||
    sources.some(
      (source) => source.providerId === contact.providerId && isHomeSource(source, 'contacts'),
    );
  const score = (contact: ContactEntity) =>
    [abilities(contact).edit, contact.data.avatar.kind === 'file', home(contact)].map(Number);
  const a = score(first);
  const b = score(second);
  const at = a.findIndex((value, index) => value !== b[index]);
  const firstWins =
    at >= 0 ? (a[at] ?? 0) > (b[at] ?? 0) : (first.createdAt ?? '') <= (second.createdAt ?? '');
  const order: [ContactEntity, ContactEntity] = firstWins ? [first, second] : [second, first];
  if (usable(order[0], order[1])) return { survivor: order[0], other: order[1] };
  if (usable(order[1], order[0])) return { survivor: order[1], other: order[0] };
  return null;
}
