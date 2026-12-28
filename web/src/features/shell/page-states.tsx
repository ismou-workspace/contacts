import { Button, Empty, PartialFailure, Skeleton } from '@ismou-workspace/ui';
import { useNavigate } from 'react-router';
import { CONTACT_WEB_PATHS } from '../../app.paths';
import { useMessages } from '../../translations';
import type { ContactsData } from '../contacts/use-contacts';
import { useContactsDialogs } from './contacts-dialogs';

/** The shape of a list while it comes. */
export function ListSkeleton() {
  return (
    <div role="status" aria-busy="true" className="grid gap-2">
      {['a', 'b', 'c', 'd', 'e', 'f'].map((row) => (
        <Skeleton key={row} className="h-14 w-full rounded-inner" />
      ))}
    </div>
  );
}

/** The shape of a person while they come. */
export function PersonSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      className="grid grid-cols-[minmax(0,340px)_minmax(0,1fr)] gap-7 phone:grid-cols-1"
    >
      <Skeleton className="aspect-[4/5] w-full rounded-box phone:aspect-[5/4]" />
      <Skeleton className="h-64 w-full rounded-box" />
    </div>
  );
}

export function LoadFailed({ onRetry }: { onRetry: () => void }) {
  const t = useMessages();
  return (
    <Empty
      title={t.states.failedTitle}
      action={
        <Button variant="white" onClick={onRetry}>
          {t.common.retry}
        </Button>
      }
    >
      {t.states.failedText}
    </Empty>
  );
}

/** One notice for the sources that didn't answer. */
export function SilentSources({ data }: { data: ContactsData }) {
  const t = useMessages();
  if (data.silent.length === 0) return null;
  const names = data.silent.map((provider) => provider.name);
  return (
    <PartialFailure sources={names} onRetry={data.refetch} className="mb-4">
      {t.states.partial(names.join(', '))}
    </PartialFailure>
  );
}

export function NoContacts() {
  const t = useMessages();
  const dialogs = useContactsDialogs();
  return (
    <Empty
      title={t.states.emptyTitle}
      action={
        <>
          <Button variant="ink" onClick={() => dialogs.newContact()}>
            {t.states.addContact}
          </Button>
          <Button variant="white" onClick={dialogs.importContacts}>
            {t.states.import}
          </Button>
        </>
      }
    >
      {t.states.emptyText}
    </Empty>
  );
}

/** A thing that is gone, with where to go instead. */
export function Gone({ what }: { what: 'contact' | 'label' | 'page' }) {
  const t = useMessages();
  const navigate = useNavigate();
  const words = {
    contact: {
      title: t.states.goneTitle,
      text: t.states.goneText,
      action: t.states.viewAll,
      to: CONTACT_WEB_PATHS.all,
    },
    label: {
      title: t.states.labelGoneTitle,
      text: t.states.labelGoneText,
      action: t.states.viewLabels,
      to: CONTACT_WEB_PATHS.labels,
    },
    page: {
      title: t.frame.notFound,
      text: undefined,
      action: t.frame.home,
      to: CONTACT_WEB_PATHS.home,
    },
  }[what];
  return (
    <Empty
      title={words.title}
      action={
        <Button variant="white" onClick={() => navigate(words.to)}>
          {words.action}
        </Button>
      }
    >
      {words.text}
    </Empty>
  );
}
