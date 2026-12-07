import { fillPath } from '@ismou-workspace/contracts';
import { useCallback, useMemo } from 'react';
import { type To, useMatch, useNavigate, useSearchParams } from 'react-router';
import { CONTACT_WEB_PARAMS, CONTACT_WEB_PATHS } from '../../app.paths';
import type { ContactEntity, ContactRef } from './contact-entity';
import { type ContactView, parseContactView } from './contact-groups';

type ContactKey = Pick<ContactEntity, 'providerId' | 'ownerId' | 'id'>;

/** The page of one contact, open beside the list. */
const contactPath = (contact: ContactKey) =>
  fillPath(CONTACT_WEB_PATHS.contact, {
    providerId: contact.providerId,
    ownerId: contact.ownerId,
    contactId: contact.id,
  });

/**
 * The screen state carried by the URL: the search, the view or the label, and the open contact
 * (of any provider). Links built here keep the search, the view and the label, so opening or
 * closing a contact never resets the list.
 */
export function useContactLocation() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const match = useMatch(CONTACT_WEB_PATHS.contact);

  const search = params.get(CONTACT_WEB_PARAMS.search) ?? '';
  const view = parseContactView(params.get(CONTACT_WEB_PARAMS.view));
  /** A label replaces the view: its contacts, alphabetically. */
  const labelId = params.get(CONTACT_WEB_PARAMS.label) ?? undefined;
  const { providerId, ownerId, contactId } = match?.params ?? {};
  const selected = useMemo<ContactRef | undefined>(
    () => (providerId && ownerId && contactId ? { providerId, ownerId, contactId } : undefined),
    [providerId, ownerId, contactId],
  );
  const query = params.toString();
  const pathname = match ? match.pathname : CONTACT_WEB_PATHS.contacts;

  const contactTo = useCallback(
    (contact: ContactKey): To => ({ pathname: contactPath(contact), search: query }),
    [query],
  );

  const listTo = useMemo<To>(
    () => ({ pathname: CONTACT_WEB_PATHS.contacts, search: query }),
    [query],
  );

  /** Same page, other view (the open contact stays open), out of any label. */
  const viewTo = useCallback(
    (nextView: ContactView): To => {
      const next = new URLSearchParams(query);
      next.delete(CONTACT_WEB_PARAMS.label);
      if (nextView === 'all') next.delete(CONTACT_WEB_PARAMS.view);
      else next.set(CONTACT_WEB_PARAMS.view, nextView);
      return { pathname, search: next.toString() };
    },
    [query, pathname],
  );

  /** Same page, the contacts of a label (the open contact stays open). */
  const labelTo = useCallback(
    (nextLabelId: string): To => {
      const next = new URLSearchParams(query);
      next.delete(CONTACT_WEB_PARAMS.view);
      next.set(CONTACT_WEB_PARAMS.label, nextLabelId);
      return { pathname, search: next.toString() };
    },
    [query, pathname],
  );

  const setSearch = useCallback(
    (value: string) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (value) next.set(CONTACT_WEB_PARAMS.search, value);
          else next.delete(CONTACT_WEB_PARAMS.search);
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );

  const openContact = useCallback(
    (contact: ContactKey) => navigate(contactTo(contact)),
    [navigate, contactTo],
  );
  const closeContact = useCallback(() => navigate(listTo), [navigate, listTo]);

  /**
   * Opens a contact found outside the list (the search across the app) in the list of every
   * contact, out of the search, view and label shown, so its row is there.
   */
  const showContact = useCallback(
    (contact: ContactKey) => navigate({ pathname: contactPath(contact) }),
    [navigate],
  );

  /** The list of every contact matching `value`: every result of a search across the app. */
  const showSearch = useCallback(
    (value: string) =>
      navigate({
        pathname: CONTACT_WEB_PATHS.contacts,
        search: new URLSearchParams({ [CONTACT_WEB_PARAMS.search]: value }).toString(),
      }),
    [navigate],
  );

  return {
    search,
    view,
    labelId,
    selected,
    contactTo,
    listTo,
    viewTo,
    labelTo,
    setSearch,
    openContact,
    closeContact,
    showContact,
    showSearch,
  };
}
