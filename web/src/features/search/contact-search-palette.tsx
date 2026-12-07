import { entityKey } from '@ismou-workspace/app-react';
import { AppLogo, SearchPalette, type SearchPaletteGroup } from '@ismou-workspace/ui';
import { useState } from 'react';
import { useMessages } from '../../translations';
import { ContactAvatar } from '../contacts/contact-avatar';
import { contactDisplayName } from '../contacts/contact-display-name';
import type { ContactEntity } from '../contacts/contact-entity';
import { useContactLocation } from '../contacts/use-contact-location';
import { providerOf } from '../contacts/use-contacts';
import { useContactSearch } from './use-contact-search';

/** What helps recognize the person, as the list and the page show it. */
function detailsOf({ data }: ContactEntity): string[] {
  return [data.email, data.phone, data.company].filter((detail): detail is string =>
    Boolean(detail),
  );
}

/**
 * The search across the app, in the sidebar (⌘K / Ctrl K): every provider's contacts matching
 * the query, or with no query, the contacts created or changed last. A contact opens in the list,
 * its page beside it; "See all results" opens the list searched.
 */
export function ContactSearchPalette() {
  const messages = useMessages();
  const t = messages.search;
  const [query, setQuery] = useState('');
  const search = useContactSearch(query);
  const { showContact, showSearch } = useContactLocation();

  // Each result names its provider only when several answer, as the list does.
  const severalProviders =
    (search.providers?.filter((provider) => provider.available).length ?? 0) > 1;

  const groups: SearchPaletteGroup[] = [
    {
      id: search.recent ? 'recent' : 'contacts',
      label: search.recent ? t.recent : t.contacts,
      items: search.contacts.map((contact) => {
        const provider = severalProviders ? providerOf(search.providers, contact) : undefined;
        return {
          id: entityKey(contact),
          title: contactDisplayName(contact.data),
          media: <ContactAvatar contact={contact.data} size={36} />,
          badge: provider && (
            <span
              title={messages.contacts.list.in(provider.name)}
              aria-label={messages.contacts.list.in(provider.name)}
              role="img"
            >
              <AppLogo src={provider.iconUrl} name={provider.name} size="inline" />
            </span>
          ),
          details: detailsOf(contact),
          onSelect: () => showContact(contact),
        };
      }),
    },
  ];

  return (
    <SearchPalette
      query={query}
      onQueryChange={setQuery}
      placeholder={t.placeholder}
      groups={groups}
      loading={search.loading}
      failed={search.failed}
      onSeeAll={showSearch}
    />
  );
}
