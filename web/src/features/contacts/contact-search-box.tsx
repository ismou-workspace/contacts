import { SearchBox } from '@ismou-workspace/ui';
import { useEffect, useRef, useState } from 'react';
import { useDebouncedCallback } from 'use-debounce';
import { useMessages } from '../../translations';
import { focusFirstContact } from './contact-list';
import { useContactLocation } from './use-contact-location';

const SEARCH_DEBOUNCE_MS = 250;

/**
 * The list's own search, filtering the list shown (the search across the app is the sidebar's
 * palette, whose "See all results" lands here). The text is local while typing and reaches the URL (`?q=`) once typing
 * settles, which is what the list fetches; Enter or ArrowDown jumps into the results.
 */
export function ContactSearchBox() {
  const t = useMessages();
  const { search, setSearch } = useContactLocation();
  const [draft, setDraft] = useState(search);
  /** The last search this box wrote, to tell its own URL updates from outside ones. */
  const written = useRef(search);

  const write = (value: string) => {
    written.current = value.trim();
    setSearch(written.current);
  };
  const debouncedWrite = useDebouncedCallback(write, SEARCH_DEBOUNCE_MS);

  // Follows changes made elsewhere ("Clear search", history navigation).
  useEffect(() => {
    if (search === written.current) return;
    written.current = search;
    debouncedWrite.cancel();
    setDraft(search);
  }, [search, debouncedWrite]);

  return (
    <SearchBox
      value={draft}
      onValueChange={(value) => {
        setDraft(value);
        debouncedWrite(value);
      }}
      onKeyDown={(event) => {
        // The results are already listed: move into them without submitting.
        if (event.key === 'ArrowDown' && focusFirstContact()) event.preventDefault();
      }}
      onSubmit={(value) => {
        debouncedWrite.cancel();
        write(value);
        // Lets the list render the results before moving into them.
        requestAnimationFrame(() => focusFirstContact());
      }}
      label={t.contacts.list.search}
      placeholder={t.contacts.list.search}
      className="max-w-md"
    />
  );
}
