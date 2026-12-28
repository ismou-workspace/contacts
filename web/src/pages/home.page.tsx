import { Navigate } from 'react-router';
import { CONTACT_WEB_PATHS } from '../app.paths';
import { useContacts } from '../features/contacts/use-contacts';
import { ListSkeleton } from '../features/shell/page-states';
import { PlacesPage } from '../features/shell/places-page';

/** Favourites, or everyone while there is none. */
export function HomePage() {
  const data = useContacts();
  if (data.isPending) {
    return (
      <PlacesPage place="favourites">
        <ListSkeleton />
      </PlacesPage>
    );
  }
  const some = data.failed || data.contacts.some((contact) => contact.data.favorite);
  return <Navigate to={some ? CONTACT_WEB_PATHS.favourites : CONTACT_WEB_PATHS.all} replace />;
}
