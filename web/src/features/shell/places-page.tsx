import { AppAccount, AppBar } from '@ismou-workspace/app-react';
import { AppPage, Words } from '@ismou-workspace/ui';
import { type ReactNode, useContext } from 'react';
import { useHref, useNavigate } from 'react-router';
import { CONTACT_WEB_PATHS } from '../../app.paths';
import { useMessages } from '../../translations';
import { ImportProgressContext } from '../imports/import-progress';
import { useContactsDialogs } from './contacts-dialogs';

export type Place = 'favourites' | 'all' | 'labels';

/** The bar of every page: its search words, New contact, and an import under way. */
export function ContactsBar({ instead }: { instead?: ReactNode }) {
  const t = useMessages();
  const dialogs = useContactsDialogs();
  const importing = useContext(ImportProgressContext);
  return (
    <AppBar
      placeholder={t.frame.placeholder}
      add={{ label: t.frame.newContact, onAct: () => dialogs.newContact() }}
      {...(instead !== undefined && { instead })}
      above={importing}
    />
  );
}

/** A page of the app's three places. */
export function PlacesPage({
  place,
  tools,
  instead,
  children,
}: {
  place: Place;
  tools?: ReactNode;
  instead?: ReactNode;
  children: ReactNode;
}) {
  const t = useMessages();
  const navigate = useNavigate();
  const hrefs: Record<Place, string> = {
    favourites: useHref(CONTACT_WEB_PATHS.favourites),
    all: useHref(CONTACT_WEB_PATHS.all),
    labels: useHref(CONTACT_WEB_PATHS.labels),
  };
  return (
    <AppPage
      words={
        <Words
          places={(['favourites', 'all', 'labels'] as const).map((id) => ({
            id,
            label: t.places[id],
            href: hrefs[id],
          }))}
          current={place}
          onSelect={(id) => navigate(CONTACT_WEB_PATHS[id as Place])}
        />
      }
      tools={tools}
      account={<AppAccount />}
      bar={<ContactsBar {...(instead !== undefined && { instead })} />}
    >
      {children}
    </AppPage>
  );
}
