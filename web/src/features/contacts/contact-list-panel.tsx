import { entityKey, useAppSession } from '@ismou-workspace/app-react';
import { Button, ErrorAlert, PageHeader, RowListSkeleton, Stack, Text } from '@ismou-workspace/ui';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useMessages } from '../../translations';
import { useContactsAssistant } from '../assistant/use-contacts-assistant';
import { labelsOf, useLabel, useLabels } from '../labels/use-labels';
import { contactsInScope, groupContacts } from './contact-groups';
import { ContactList } from './contact-list';
import { ContactListEmpty } from './contact-list-empty';
import { ContactSearchBox } from './contact-search-box';
import { useContactActions } from './use-contact-actions';
import { useContactLocation } from './use-contact-location';
import { mixesProviders, providerOf, useContacts } from './use-contacts';

export interface ContactListPanelProps {
  /** The detail panel is open beside the list. */
  compact: boolean;
}

/**
 * The list column: the view's (or the label's) title and count, its search, then the grouped
 * contacts of every provider, or an empty state.
 */
export function ContactListPanel({ compact }: ContactListPanelProps) {
  const t = useMessages();
  const location = useContactLocation();
  const { search, view, labelId, selected } = location;
  const { account } = useAppSession();
  const contacts = useContacts(search);
  const labels = useLabels();
  const label = useLabel(labelId);
  const unknownLabel = labelId !== undefined && labels.isSuccess && !label;
  const contactActions = useContactActions();
  // Fixed for the panel's lifetime, so "Today" doesn't move under the pointer.
  const [now] = useState(() => Date.now());

  const providers = contacts.data?.providers;
  // Each row names its provider only when the list mixes several.
  const severalProviders = mixesProviders(providers, contacts.data?.entities ?? []);
  const unavailable = providers?.filter((provider) => !provider.available) ?? [];

  const groups = useMemo(() => {
    if (!contacts.data) return [];
    const scoped = contactsInScope(contacts.data.entities, { view, label, accountId: account.id });
    return groupContacts(scoped, label ? 'all' : view, now, t.contacts.groups);
  }, [contacts.data, view, label, account.id, now, t]);
  const shown = groups.reduce((total, group) => total + group.contacts.length, 0);

  function renderBody() {
    if (contacts.isError) {
      return <ErrorAlert title={t.contacts.list.loadFailed} error={contacts.error} />;
    }
    if (unknownLabel) {
      return (
        <ContactListEmpty
          reason="unknown-label"
          action={
            <Button asChild variant="outline" size="sm">
              <Link to={location.viewTo('all')}>{t.contacts.list.backToAll}</Link>
            </Button>
          }
        />
      );
    }
    if (!contacts.data) {
      return <RowListSkeleton label={t.contacts.list.loading} rows={6} />;
    }
    if (shown > 0) {
      return (
        <Stack>
          <ErrorAlert title={t.contacts.move.failed} error={contactActions.moveError} />
          <ErrorAlert title={t.labels.picker.saveFailed} error={contactActions.labelError} />
          <ContactList
            groups={groups}
            selectedKey={
              selected &&
              entityKey({
                providerId: selected.providerId,
                ownerId: selected.ownerId,
                id: selected.contactId,
              })
            }
            contactTo={location.contactTo}
            providerFor={(contact) =>
              severalProviders ? providerOf(providers, contact) : undefined
            }
            labelsFor={(contact) => labelsOf(labels.data?.labels, contact)}
            compact={compact}
            onEscape={location.closeContact}
            actionsFor={(contact) => contactActions.actionsFor(contact)}
          />
        </Stack>
      );
    }
    if (search) {
      return (
        <ContactListEmpty
          reason="no-results"
          search={search}
          action={
            <Button variant="outline" size="sm" onClick={() => location.setSearch('')}>
              {t.contacts.list.clearSearch}
            </Button>
          }
        />
      );
    }
    if (label) return <ContactListEmpty reason="empty-label" />;
    if (view === 'shared') return <ContactListEmpty reason="no-shared" />;
    if (view === 'recent' && contacts.data.entities.length > 0) {
      return <ContactListEmpty reason="no-recent" />;
    }
    return <ContactListEmpty reason="empty" />;
  }

  const title = labelId
    ? (label?.name ?? (unknownLabel ? t.contacts.list.labelTitle : ' '))
    : t.contacts.views[view];
  const count = !contacts.data
    ? ' '
    : search
      ? t.contacts.list.results(shown, search)
      : t.contacts.list.people(shown);
  useContactsAssistant({
    title,
    contacts: contacts.data && groups.flatMap((group) => group.contacts),
    labels: labels.data?.labels,
    label,
  });

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="max-w-6xl shrink-0 px-(--frame-gutter) pt-8 pb-8">
        <Stack>
          <PageHeader title={title} description={count} />
          <ContactSearchBox />
        </Stack>
      </div>
      {/* Its contacts end past the assistant's composer, when one floats over the panels. */}
      <div className="min-h-0 flex-1 overflow-y-auto pb-(--frame-clearance)">
        <Stack gap="lg" className="max-w-6xl px-(--frame-gutter) pb-10">
          {unavailable.map((provider) => (
            <Text key={provider.id} muted>
              {t.contacts.list.unavailable(provider.name)}
            </Text>
          ))}
          {renderBody()}
        </Stack>
      </div>
      {contactActions.dialogs}
    </div>
  );
}
