import {
  AppAccount,
  useAppSession,
  useDirectoryAccounts,
  usePageContext,
  usePlatformShortcuts,
  useUndoable,
} from '@ismou-workspace/app-react';
import { CORE_PROTOCOL_PATHS } from '@ismou-workspace/contracts';
import {
  AppPage,
  Button,
  Display,
  Dot,
  IconButton,
  Menu,
  type MenuItem,
  Notice,
  PageHead,
  PersonPage,
  ReadOnlyNotice,
} from '@ismou-workspace/ui';
import { navigateToUrl } from '@ismou-workspace/web-kit';
import { EyeIcon, PhoneIcon, PlusIcon, StarIcon, TagIcon } from '@phosphor-icons/react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { CONTACT_WEB_PATHS, labelPath } from '../app.paths';
import { pageEntity } from '../features/bar/page-entity';
import { callUrl, useContactMenu, useMailUrl } from '../features/contacts/contact-actions';
import { contactDisplayName, contactFullName } from '../features/contacts/contact-display-name';
import type { ContactEntity, ContactRef } from '../features/contacts/contact-entity';
import { labelsOf } from '../features/contacts/contact-groups';
import { useContactAbilities } from '../features/contacts/use-contact-abilities';
import { useContactOperations } from '../features/contacts/use-contact-operations';
import { useContact, useContacts } from '../features/contacts/use-contacts';
import { useListView } from '../features/directory/use-list-view';
import { useLabelItems } from '../features/labels/label-menu';
import { useLabels } from '../features/labels/use-labels';
import { Origin } from '../features/person/origin';
import { usePersonLines } from '../features/person/person-lines';
import { SharedWith } from '../features/person/shared-with';
import { useContactsDialogs } from '../features/shell/contacts-dialogs';
import { Gone, LoadFailed, PersonSkeleton } from '../features/shell/page-states';
import { ContactsBar, PlacesPage } from '../features/shell/places-page';
import { useMessages } from '../translations';

function useBack() {
  const navigate = useNavigate();
  const state = useLocation().state as { from?: string } | null;
  // Back to the place the person was opened from, else everyone.
  return () => navigate(state?.from ?? CONTACT_WEB_PATHS.all);
}

export function PersonRoute() {
  const { providerId = '', ownerId = '', contactId = '' } = useParams();
  const ref: ContactRef = { providerId, ownerId, contactId };
  const data = useContact(ref);
  const list = useContacts();
  const view = useListView(list.contacts);
  const { contact } = data;

  if (contact) {
    // Remounted per contact: a line being edited never passes to another.
    return <Person key={JSON.stringify([providerId, ownerId, contactId])} contact={contact} />;
  }
  // The places stay on top, as they do over any state of the place.
  return (
    <PlacesPage place="all" tools={<Display items={view.items} active={view.active} />}>
      {data.failed ? (
        <LoadFailed onRetry={data.refetch} />
      ) : data.isPending ? (
        <PersonSkeleton />
      ) : (
        <Gone what="contact" />
      )}
    </PlacesPage>
  );
}

function Person({ contact }: { contact: ContactEntity }) {
  const t = useMessages();
  const back = useBack();
  const navigate = useNavigate();
  const { account, coreUrl } = useAppSession();
  const { provider } = useContact({
    providerId: contact.providerId,
    ownerId: contact.ownerId,
    contactId: contact.id,
  });
  const abilities = useContactAbilities()(contact, provider);
  const operations = useContactOperations();
  const { done } = useUndoable();
  const dialogs = useContactsDialogs();
  const menu = useContactMenu();
  const mailUrl = useMailUrl();
  const labelItems = useLabelItems();
  const { labels } = useLabels();
  const { data } = contact;
  const { lines, additions, dialog } = usePersonLines(contact, abilities.edit);
  const [email] = data.emails;
  const [phone] = data.phones;
  const name = contactFullName(data);
  const phonetic = [data.phoneticFirstName, data.phoneticMiddleName, data.phoneticLastName]
    .filter(Boolean)
    .join(' ');
  const said = [data.nickname && `“${data.nickname}”`, phonetic && t.person.pronounced(phonetic)]
    .filter(Boolean)
    .join('. ');
  const from = (useLocation().state as { from?: string } | null)?.from;
  const place = from?.startsWith(CONTACT_WEB_PATHS.favourites)
    ? t.places.favourites
    : from?.startsWith(CONTACT_WEB_PATHS.labels)
      ? t.places.labels
      : t.places.all;
  usePlatformShortcuts(
    [
      {
        keys: 'E',
        label: t.actions.edit,
        when: abilities.edit,
        run: () => dialogs.editContact(contact),
      },
      {
        keys: 'S',
        label: t.actions.favourite,
        when: abilities.star,
        run: () => void operations.star([contact], !data.favorite),
      },
      {
        keys: 'Delete',
        label: t.actions.delete,
        when: abilities.remove !== null,
        run: () => {
          if (abilities.received) return dialogs.leave(contact);
          void operations.remove([contact]);
          back();
        },
      },
    ],
    { group: t.frame.group },
  );
  usePageContext({
    title: contactDisplayName(data),
    description: 'The page of one contact.',
    entities: [pageEntity(contact, true)],
  });

  const items = menu(contact, { onPage: true });
  const notice =
    !abilities.edit && provider && !provider.writable ? (
      <ReadOnlyNotice
        source={provider.name}
        onGrant={() => navigateToUrl(new URL(CORE_PROTOCOL_PATHS.sourcesPage, coreUrl).href)}
      />
    ) : !abilities.edit && abilities.received ? (
      <SharedNotice contact={contact} />
    ) : undefined;
  const carried = labelsOf(labels, contact);

  return (
    <AppPage
      head={
        <PageHead
          title={name}
          onBack={back}
          path={[{ label: place, onSelect: back }]}
          {...(said && { sentence: said })}
          actions={
            email
              ? [
                  {
                    id: 'email',
                    label: t.actions.write,
                    onAct: () => window.location.assign(mailUrl(email.address)),
                  },
                ]
              : []
          }
          tools={
            <>
              {phone && (
                <IconButton
                  icon={PhoneIcon}
                  label={t.actions.call}
                  variant="white"
                  onClick={() => window.location.assign(callUrl(phone.number))}
                />
              )}
              {abilities.star && (
                <IconButton
                  icon={StarIcon}
                  label={data.favorite ? t.actions.removeFavourite : t.actions.addFavourite}
                  aria-pressed={data.favorite}
                  onClick={() => void operations.star([contact], !data.favorite)}
                />
              )}
            </>
          }
          menu={items}
          account={<AppAccount />}
        />
      }
      bar={<ContactsBar />}
    >
      <PersonPage
        name={name}
        lines={lines}
        empty={t.person.empty}
        {...(data.avatar.kind === 'file' ? { photo: data.avatar.url } : { seed: data.avatar.seed })}
        {...(abilities.photo && { onPortrait: () => dialogs.photo(contact) })}
        {...(notice && { notice })}
        onCopied={(line) => {
          const list = line.id?.split(':')[0];
          done({
            message:
              list === 'phones'
                ? t.toasts.numberCopied
                : list === 'emails'
                  ? t.toasts.emailCopied
                  : t.toasts.copied,
          });
        }}
        foot={
          <div className="flex flex-wrap items-center gap-2">
            {carried.map((label) => (
              <Button
                key={label.id}
                size="small"
                variant="mist"
                onClick={() => navigate(labelPath(label.id))}
              >
                <Dot tint={label.color} />
                {label.name}
              </Button>
            ))}
            <Menu
              items={labelItems([contact])}
              trigger={
                <Button size="small" icon={TagIcon}>
                  {t.actions.labels}
                </Button>
              }
            />
            {abilities.edit && (
              <Menu
                items={additions satisfies MenuItem[]}
                trigger={
                  <Button size="small" icon={PlusIcon}>
                    {t.person.add}
                  </Button>
                }
              />
            )}
          </div>
        }
      >
        <Origin contact={contact} provider={provider} abilities={abilities} />
        <SharedWith
          addresses={data.emails.map((one) => one.address.toLowerCase())}
          ownAddress={account.email.toLowerCase()}
        />
      </PersonPage>
      {dialog}
    </AppPage>
  );
}

function SharedNotice({ contact }: { contact: ContactEntity }) {
  const t = useMessages();
  const owners = useDirectoryAccounts([contact.ownerId]);
  const owner = owners.get(contact.ownerId)?.name ?? t.list.someone;
  return (
    <Notice tone="info" icon={EyeIcon} small>
      {t.person.sharedReadOnly(owner)}
    </Notice>
  );
}
