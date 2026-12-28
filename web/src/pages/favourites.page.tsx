import { entityKey, usePageContext } from '@ismou-workspace/app-react';
import { useLocale } from '@ismou-workspace/translations/react';
import { Empty, Faces, Skeleton, type WallItem } from '@ismou-workspace/ui';
import { faceSvg } from '@ismou-workspace/ui/face';
import { useNavigate } from 'react-router';
import { personPath } from '../app.paths';
import { pageEntity } from '../features/bar/page-entity';
import { useContactMenu } from '../features/contacts/contact-actions';
import { contactDisplayName } from '../features/contacts/contact-display-name';
import { useContacts } from '../features/contacts/use-contacts';
import { UpcomingEvents } from '../features/favourites/upcoming-events';
import { usePhotoRatios } from '../features/favourites/use-photo-ratios';
import { LoadFailed, NoContacts, SilentSources } from '../features/shell/page-states';
import { PlacesPage } from '../features/shell/places-page';
import { useMessages } from '../translations';

export function FavouritesPage() {
  const t = useMessages();
  const locale = useLocale();
  const navigate = useNavigate();
  const data = useContacts();
  const menu = useContactMenu();
  const collator = new Intl.Collator(locale, { sensitivity: 'base' });
  const favourites = data.contacts
    .filter((contact) => contact.data.favorite)
    .sort((a, b) => collator.compare(a.data.fullName, b.data.fullName));
  const ratios = usePhotoRatios(
    favourites.flatMap(({ data }) => (data.avatar.kind === 'file' ? data.avatar.url : [])),
  );
  usePageContext({
    title: t.places.favourites,
    description: 'The favourite contacts.',
    entities: favourites.slice(0, 100).map((contact) => pageEntity(contact, false)),
  });

  const faces: WallItem[] = favourites.map((contact) => {
    const { avatar } = contact.data;
    return {
      id: entityKey(contact),
      name: contactDisplayName(contact.data),
      ...(avatar.kind === 'file'
        ? { image: avatar.url, ratio: ratios.get(avatar.url) ?? 1 }
        : {
            image: `data:image/svg+xml,${encodeURIComponent(faceSvg(avatar.seed))}`,
            ratio: 1,
          }),
      onOpen: () => navigate(personPath(contact), { state: { from: '/favourites' } }),
      actions: menu(contact),
    };
  });

  return (
    <PlacesPage place="favourites">
      <SilentSources data={data} />
      {data.failed ? (
        <LoadFailed onRetry={data.refetch} />
      ) : data.isPending ? (
        <div role="status" aria-busy="true" className="flex flex-wrap gap-2">
          {['a', 'b', 'c'].map((tile) => (
            <Skeleton key={tile} className="h-[330px] flex-1 rounded-inner phone:h-[210px]" />
          ))}
        </div>
      ) : data.contacts.length === 0 ? (
        <NoContacts />
      ) : favourites.length === 0 ? (
        <Empty title={t.favourites.emptyTitle}>{t.favourites.emptyText}</Empty>
      ) : (
        <>
          <Faces items={faces} label={t.places.favourites} />
          <UpcomingEvents favourites={favourites} />
        </>
      )}
    </PlacesPage>
  );
}
