import type { ProviderSummary } from '@ismou-workspace/contracts';
import { matchRanges } from '@ismou-workspace/ui';
import { useDebounce } from 'use-debounce';
import { contactDisplayName } from '../contacts/contact-display-name';
import type { ContactEntity } from '../contacts/contact-entity';
import { useAllContacts, useContacts } from '../contacts/use-contacts';

/** The query reaches the providers once typing settles. */
export const SEARCH_DEBOUNCE_MS = 250;
/** How many contacts the palette shows; "See all results" lists the rest. */
export const SEARCH_RESULT_LIMIT = 5;

/** When a contact last changed, else when it was created: none for a provider not saying. */
function lastChange({ updatedAt, createdAt }: ContactEntity): number | undefined {
  const date = updatedAt ?? createdAt;
  return date === null ? undefined : Date.parse(date);
}

/** The contacts created or changed last, the latest first. */
export function recentContacts(contacts: readonly ContactEntity[], limit: number): ContactEntity[] {
  return contacts
    .flatMap((contact) => {
      const changed = lastChange(contact);
      return changed === undefined || Number.isNaN(changed) ? [] : [{ contact, changed }];
    })
    .sort((a, b) => b.changed - a.changed)
    .slice(0, limit)
    .map(({ contact }) => contact);
}

/**
 * The contacts matching `query`, those whose name holds it first (then those matched by an
 * email or a company), each part in the providers' order.
 */
export function rankContacts(contacts: readonly ContactEntity[], query: string): ContactEntity[] {
  const byName = (contact: ContactEntity) =>
    matchRanges(contactDisplayName(contact.data), query).length > 0;
  return [...contacts.filter(byName), ...contacts.filter((contact) => !byName(contact))];
}

export interface ContactSearch {
  /** The query's results, or with no query, the contacts created or changed last. */
  contacts: ContactEntity[];
  /** Whether `contacts` are the recent ones (there is no query). */
  recent: boolean;
  providers: readonly ProviderSummary[] | undefined;
  loading: boolean;
  failed: boolean;
}

/**
 * The search across the app: every provider's contacts matching the query, searched by the
 * providers (the relay's `search`) once typing settles; the last results stay meanwhile. With no
 * query, the contacts created or changed last, from the list every screen already holds.
 */
export function useContactSearch(query: string): ContactSearch {
  const trimmed = query.trim();
  const [settled] = useDebounce(trimmed, SEARCH_DEBOUNCE_MS);
  const all = useAllContacts();
  // With no settled query, its key is the list of every contact: nothing more is fetched.
  const found = useContacts(settled);

  if (!trimmed) {
    return {
      contacts: recentContacts(all.data?.entities ?? [], SEARCH_RESULT_LIMIT),
      recent: true,
      providers: all.data?.providers,
      loading: all.isPending,
      failed: all.isError,
    };
  }
  // The first query is still being typed: there is nothing of it to show yet.
  const searched = settled !== '';
  return {
    contacts: searched
      ? rankContacts(found.data?.entities ?? [], settled).slice(0, SEARCH_RESULT_LIMIT)
      : [],
    recent: false,
    providers: found.data?.providers,
    loading: settled !== trimmed || found.isPending || found.isPlaceholderData,
    failed: searched && found.isError,
  };
}
