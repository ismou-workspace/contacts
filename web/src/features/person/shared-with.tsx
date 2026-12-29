import {
  entityCard,
  entityKey,
  searchDirectory,
  useEntities,
  useEntityTypes,
  useGivenShares,
  useHasPermission,
} from '@ismou-workspace/app-react';
import {
  CalendarEventSchema,
  EVENT_TYPE_ID,
  nearestOccurrence,
} from '@ismou-workspace/calendar-contracts';
import type { EntityCard as Card, Entity } from '@ismou-workspace/contracts';
import { DRIVE_ITEM_TYPE_ID, DriveItemSchema } from '@ismou-workspace/drive-contracts';
import { EMAIL_TYPE_ID, EmailSchema } from '@ismou-workspace/mail-contracts';
import { useFormatLocale, useLocale } from '@ismou-workspace/translations/react';
import { GroupTitle, List, PersonTiles, Row, Surface } from '@ismou-workspace/ui';
import { kindOf } from '@ismou-workspace/ui/brand/kind-icons';
import { EnvelopeSimpleIcon } from '@phosphor-icons/react';
import { useQueries } from '@tanstack/react-query';
import { useMessages } from '../../translations';
import { EventTile } from '../events/event-tile';

const MOST_ADDRESSES = 10;
const EVENTS = 2;
const EMAILS = 3;
const FILES = 3;

const open = (entity: Entity) => () => {
  if (entity.url) window.location.assign(entity.url);
};

/** The list of a type: nothing without its permission or a provider. */
function useCards<T>(type: string, allowed: boolean) {
  const definition = useEntityTypes()?.get(type);
  const locale = useLocale();
  if (!allowed || !definition) return () => undefined;
  return (entity: Entity<T>): Card => entityCard(definition, entity, locale);
}

/** Events with these addresses: to come first, then the latest. */
function useEventsWith(addresses: string) {
  const allowed = useHasPermission(`${EVENT_TYPE_ID}:read`) && addresses !== '';
  const list = useEntities(
    EVENT_TYPE_ID,
    CalendarEventSchema,
    { params: { with: addresses } },
    { enabled: allowed },
  );
  const card = useCards(EVENT_TYPE_ID, allowed);
  const now = new Date();
  const found = (list.data?.entities ?? [])
    .flatMap((entity) => {
      const next = nearestOccurrence(entity.data, now);
      return next ? [{ entity, next }] : [];
    })
    .sort((a, b) =>
      a.next.upcoming === b.next.upcoming
        ? (a.next.start.getTime() - b.next.start.getTime()) * (a.next.upcoming ? 1 : -1)
        : Number(b.next.upcoming) - Number(a.next.upcoming),
    )
    .slice(0, EVENTS);
  return found.flatMap(({ entity, next }) => {
    const drawn = card(entity);
    if (drawn?.shape !== 'event') return [];
    return [{ entity, card: { ...drawn, start: next.start.toISOString() } }];
  });
}

/** Emails to or from these addresses, the latest first. */
function useEmailsWith(addresses: string) {
  const allowed = useHasPermission(`${EMAIL_TYPE_ID}:read`) && addresses !== '';
  const list = useEntities(
    EMAIL_TYPE_ID,
    EmailSchema,
    { params: { with: addresses, limit: String(EMAILS) } },
    { enabled: allowed },
  );
  const card = useCards(EMAIL_TYPE_ID, allowed);
  return [...(list.data?.entities ?? [])]
    .sort((a, b) => b.data.date.localeCompare(a.data.date))
    .slice(0, EMAILS)
    .flatMap((entity) => {
      const drawn = card(entity);
      return drawn?.shape === 'message' ? [{ entity, card: drawn }] : [];
    });
}

/** The accounts of this server holding one of these addresses. */
function useAccountsOf(addresses: readonly string[]) {
  const allowed = useHasPermission('directory:read');
  const results = useQueries({
    queries: addresses.map((address) => ({
      queryKey: ['directory', { search: address }],
      queryFn: ({ signal }: { signal: AbortSignal }) => searchDirectory(address, signal),
      enabled: allowed,
    })),
  });
  return results.flatMap(
    (result, index) =>
      result.data?.accounts.filter((account) => account.email.toLowerCase() === addresses[index]) ??
      [],
  );
}

/** Files that account shared with the reader, and those the reader shared with it. */
function useFilesWith(addresses: readonly string[]) {
  const accounts = new Set(useAccountsOf(addresses).map((account) => account.id));
  const allowed = useHasPermission(`${DRIVE_ITEM_TYPE_ID}:read`) && accounts.size > 0;
  const list = useEntities(
    DRIVE_ITEM_TYPE_ID,
    DriveItemSchema,
    { params: { files: 'true' } },
    { enabled: allowed },
  );
  const given = useGivenShares(DRIVE_ITEM_TYPE_ID);
  const card = useCards(DRIVE_ITEM_TYPE_ID, allowed);
  return (list.data?.entities ?? [])
    .filter(
      (entity) =>
        accounts.has(entity.ownerId) ||
        given.get(entityKey(entity))?.some((account) => accounts.has(account.id)),
    )
    .sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))
    .slice(0, FILES)
    .flatMap((entity) => {
      const drawn = card(entity);
      return drawn?.shape === 'file' ? [{ entity, card: drawn }] : [];
    });
}

/**
 * "Events, emails and files": what the person and the reader have in common, asked by address.
 * Each comes on its own; what is missing shows nothing.
 */
export function SharedWith({
  addresses,
  ownAddress,
}: {
  addresses: readonly string[];
  /** The reader's: an email from it was sent by them. */
  ownAddress: string;
}) {
  const t = useMessages();
  const dates = useFormatLocale();
  const asked = addresses.slice(0, MOST_ADDRESSES);
  const events = useEventsWith(asked.join(','));
  const emails = useEmailsWith(asked.join(','));
  const files = useFilesWith(asked);
  if (events.length + emails.length + files.length === 0) return null;
  const day = new Intl.DateTimeFormat(dates, { day: 'numeric', month: 'long' });

  return (
    <section className="pt-3">
      <GroupTitle>{t.person.between}</GroupTitle>
      <div className="grid gap-2">
        {events.length > 0 && (
          <PersonTiles>
            {events.map(({ entity, card }) => (
              <EventTile key={entityKey(entity)} card={card} onOpen={open(entity)} />
            ))}
          </PersonTiles>
        )}
        {emails.length + files.length > 0 && (
          <Surface padding="rows" elevation="rest">
            <List>
              {emails.map(({ entity, card }) => (
                <Row
                  key={entityKey(entity)}
                  media={{ icon: EnvelopeSimpleIcon }}
                  title={card.subject}
                  detail={`${entity.data.from?.address.toLowerCase() === ownAddress ? t.person.emailSent : t.person.email}, ${day.format(new Date(entity.data.date))}`}
                  onOpen={open(entity)}
                />
              ))}
              {files.map(({ entity, card }) => (
                <Row
                  key={entityKey(entity)}
                  media={{ kind: kindOf(card.contentType, card.name) }}
                  title={card.name}
                  detail={t.person.file}
                  onOpen={open(entity)}
                />
              ))}
            </List>
          </Surface>
        )}
      </div>
    </section>
  );
}
