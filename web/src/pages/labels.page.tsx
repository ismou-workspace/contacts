import { usePageContext } from '@ismou-workspace/app-react';
import { useLocale } from '@ismou-workspace/translations/react';
import { Folder, FolderGrid } from '@ismou-workspace/ui';
import { faceSvg } from '@ismou-workspace/ui/face';
import { useNavigate } from 'react-router';
import { labelPath } from '../app.paths';
import { contactDisplayName } from '../features/contacts/contact-display-name';
import { holds } from '../features/contacts/contact-groups';
import { useContacts } from '../features/contacts/use-contacts';
import { useLabelMenu } from '../features/labels/use-label-menu';
import { useLabels } from '../features/labels/use-labels';
import { useContactsDialogs } from '../features/shell/contacts-dialogs';
import { ListSkeleton, LoadFailed, SilentSources } from '../features/shell/page-states';
import { PlacesPage } from '../features/shell/places-page';
import { useMessages } from '../translations';

export function LabelsPage() {
  const t = useMessages();
  const locale = useLocale();
  const navigate = useNavigate();
  const data = useContacts();
  const { labels, isPending } = useLabels();
  const dialogs = useContactsDialogs();
  const labelMenu = useLabelMenu();
  const collator = new Intl.Collator(locale, { sensitivity: 'base' });
  usePageContext({
    title: t.places.labels,
    description: `Labels: ${labels.map((label) => label.name).join(', ')}.`,
  });

  return (
    <PlacesPage place="labels">
      <SilentSources data={data} />
      {data.failed ? (
        <LoadFailed onRetry={data.refetch} />
      ) : data.isPending || isPending ? (
        <ListSkeleton />
      ) : (
        <FolderGrid>
          {labels.map((label) => {
            const members = data.contacts
              .filter((contact) => holds(label, contact))
              .sort((a, b) => collator.compare(a.data.fullName, b.data.fullName));
            return (
              <Folder
                key={label.id}
                name={label.name}
                detail={
                  members
                    .slice(0, 3)
                    .map((contact) => contactDisplayName(contact.data))
                    .join(', ') || t.labels.none
                }
                previews={members.slice(0, 3).map(({ id, data: { avatar } }) => ({
                  id,
                  image:
                    avatar.kind === 'file'
                      ? avatar.url
                      : `data:image/svg+xml,${encodeURIComponent(faceSvg(avatar.seed))}`,
                }))}
                onOpen={() => navigate(labelPath(label.id))}
                actions={labelMenu(label)}
              />
            );
          })}
          <Folder name={t.labels.new} detail="" onOpen={() => dialogs.editLabel()} />
        </FolderGrid>
      )}
    </PlacesPage>
  );
}
