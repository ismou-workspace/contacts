import { usePageContext } from '@ismou-workspace/app-react';
import { Button, Display, Empty, FilterTags } from '@ismou-workspace/ui';
import { useEffect } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { CONTACT_WEB_PATHS } from '../app.paths';
import { useContacts } from '../features/contacts/use-contacts';
import { ContactList } from '../features/directory/contact-list';
import { useListView } from '../features/directory/use-list-view';
import { useContactsDialogs } from '../features/shell/contacts-dialogs';
import { ListSkeleton, LoadFailed, NoContacts, SilentSources } from '../features/shell/page-states';
import { PlacesPage } from '../features/shell/places-page';
import { useMessages } from '../translations';

/** The `/new` and `/duplicates` addresses open their dialog over the list, once. */
function useAddressedDialog() {
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const dialogs = useContactsDialogs();
  const navigate = useNavigate();
  const address = `${pathname}?${params}`;
  // Once per address: the dialogs are stable enough, the address is what asks.
  useEffect(() => {
    const back = () => navigate(CONTACT_WEB_PATHS.all, { replace: true });
    if (pathname === CONTACT_WEB_PATHS.new) {
      const value = (name: string) => params.get(name) ?? undefined;
      dialogs.newContact(
        {
          firstName: value('firstName'),
          lastName: value('lastName'),
          email: value('email'),
          phone: value('phone'),
        },
        back,
      );
    } else if (pathname === CONTACT_WEB_PATHS.duplicates) dialogs.duplicates(back);
  }, [address]);
}

export function AllPage() {
  const t = useMessages();
  const data = useContacts();
  const view = useListView(data.contacts);
  const { search, show, contacts: shown } = view;
  useAddressedDialog();
  usePageContext({
    title: t.places.all,
    description: search ? `Contacts matching "${search}".` : 'All contacts.',
  });

  const empty = () => {
    if (search) {
      return (
        <Empty
          title={t.states.noResultTitle(search)}
          action={
            <Button variant="white" onClick={view.clearSearch}>
              {t.states.clearSearch}
            </Button>
          }
        >
          {t.states.noResultText}
        </Empty>
      );
    }
    const words = {
      recent: [t.list.emptyRecentTitle, t.list.emptyRecentText],
      shared: [t.list.emptySharedTitle, t.list.emptySharedText],
      unlabelled: [t.list.emptyUnlabelledTitle, t.list.emptyUnlabelledText],
    };
    if (!show) return <NoContacts />;
    const [title = '', text] = words[show];
    return <Empty title={title}>{text}</Empty>;
  };

  return (
    <ContactList contacts={shown} arrangement={view.arrangement}>
      {({ list, instead }) => (
        <PlacesPage
          place="all"
          instead={instead}
          tools={<Display items={view.items} active={view.active} />}
        >
          <SilentSources data={data} />
          <FilterTags tags={view.tags} className="mb-4" />
          {data.failed ? (
            <LoadFailed onRetry={data.refetch} />
          ) : data.isPending ? (
            <ListSkeleton />
          ) : shown.length === 0 ? (
            empty()
          ) : (
            <>
              {list}
              <p className="pt-7 text-center text-grey text-small">{t.list.count(shown.length)}</p>
            </>
          )}
        </PlacesPage>
      )}
    </ContactList>
  );
}
