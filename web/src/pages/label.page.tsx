import { AppAccount, usePageContext } from '@ismou-workspace/app-react';
import { useLocale } from '@ismou-workspace/translations/react';
import { AppPage, Button, Display, Empty, FilterTags, PageHead } from '@ismou-workspace/ui';
import { EnvelopeSimpleIcon } from '@phosphor-icons/react';
import { useNavigate, useParams } from 'react-router';
import { CONTACT_WEB_PATHS } from '../app.paths';
import { useMailUrl } from '../features/contacts/contact-actions';
import { holds } from '../features/contacts/contact-groups';
import { useContacts } from '../features/contacts/use-contacts';
import { ContactList } from '../features/directory/contact-list';
import { useListView } from '../features/directory/use-list-view';
import { useLabelMenu } from '../features/labels/use-label-menu';
import { useLabels } from '../features/labels/use-labels';
import { Gone, ListSkeleton, LoadFailed, SilentSources } from '../features/shell/page-states';
import { ContactsBar } from '../features/shell/places-page';
import { useMessages } from '../translations';

export function LabelPage() {
  const t = useMessages();
  const locale = useLocale();
  const navigate = useNavigate();
  const { labelId = '' } = useParams();
  const data = useContacts();
  const { labels, isPending } = useLabels();
  const labelMenu = useLabelMenu();
  const mailUrl = useMailUrl();
  const label = labels.find(({ id }) => id === labelId);
  const collator = new Intl.Collator(locale, { sensitivity: 'base' });
  const members = label
    ? data.contacts
        .filter((contact) => holds(label, contact))
        .sort((a, b) => collator.compare(a.data.fullName, b.data.fullName))
    : [];
  const view = useListView(members);
  const addresses = members.flatMap((contact) => contact.data.emails[0]?.address ?? []);
  usePageContext(
    label ? { title: label.name, description: `The contacts labelled "${label.name}".` } : {},
  );
  const back = () => navigate(CONTACT_WEB_PATHS.labels);

  if (!label) {
    return (
      <AppPage
        head={<PageHead title={t.places.labels} onBack={back} account={<AppAccount />} />}
        bar={<ContactsBar />}
      >
        {isPending ? <ListSkeleton /> : <Gone what="label" />}
      </AppPage>
    );
  }
  return (
    <ContactList contacts={view.contacts} arrangement={view.arrangement}>
      {({ list, instead }) => (
        <AppPage
          head={
            <PageHead
              title={label.name}
              onBack={back}
              path={[{ label: t.places.labels, onSelect: back }]}
              sentence={t.labels.people(members.length)}
              actions={
                addresses.length > 0
                  ? [
                      {
                        id: 'email-all',
                        label: t.labels.emailAll,
                        icon: EnvelopeSimpleIcon,
                        onAct: () => window.location.assign(mailUrl(...addresses)),
                      },
                    ]
                  : []
              }
              menu={labelMenu(label, back)}
              tools={<Display items={view.items} active={view.active} />}
              account={<AppAccount />}
            />
          }
          bar={<ContactsBar {...(instead !== undefined && { instead })} />}
        >
          <SilentSources data={data} />
          <FilterTags tags={view.tags} className="mb-4" />
          {data.failed ? (
            <LoadFailed onRetry={data.refetch} />
          ) : data.isPending ? (
            <ListSkeleton />
          ) : members.length === 0 ? (
            <Empty
              title={t.labels.emptyTitle}
              action={
                <Button variant="white" onClick={() => navigate(CONTACT_WEB_PATHS.all)}>
                  {t.states.viewAll}
                </Button>
              }
            >
              {t.labels.emptyText}
            </Empty>
          ) : (
            list
          )}
        </AppPage>
      )}
    </ContactList>
  );
}
