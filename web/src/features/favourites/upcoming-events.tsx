import {
  entityCard,
  entityKey,
  entityQueryKeys,
  listEntities,
  useEntityTypes,
  useHasPermission,
} from '@ismou-workspace/app-react';
import {
  birthdaysInRange,
  CalendarEventSchema,
  EVENT_TYPE_ID,
  expandOccurrences,
  MAX_EVENT_WITH_ADDRESSES,
} from '@ismou-workspace/calendar-contracts';
import { useFormatLocale } from '@ismou-workspace/translations/react';
import { GroupTitle } from '@ismou-workspace/ui';
import { useQueries } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { personPath } from '../../app.paths';
import { useMessages } from '../../translations';
import { contactDisplayName } from '../contacts/contact-display-name';
import type { ContactEntity } from '../contacts/contact-entity';
import { type EventCard, EventTile } from '../events/event-tile';

const DAYS = 21;
const SHOWN = 6;
const DAY_MS = 24 * 60 * 60 * 1000;

function chunks<T>(items: readonly T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size),
  );
}

interface Upcoming {
  id: string;
  at: number;
  card: EventCard;
  open: () => void;
}

/**
 * What is coming with the favourites: events of the next three weeks with one as a guest, and
 * their birthdays. Nothing without events, their permission, or anything to show.
 */
export function UpcomingEvents({ favourites }: { favourites: readonly ContactEntity[] }) {
  const t = useMessages();
  const locale = useFormatLocale();
  const navigate = useNavigate();
  const allowed = useHasPermission(`${EVENT_TYPE_ID}:read`);
  const definition = useEntityTypes()?.get(EVENT_TYPE_ID);
  const addresses = [
    ...new Set(
      favourites.flatMap((one) => one.data.emails.map((email) => email.address.toLowerCase())),
    ),
  ].sort();
  const lists = useQueries({
    queries: chunks(addresses, MAX_EVENT_WITH_ADDRESSES).map((group) => {
      const options = { params: { with: group.join(',') } };
      return {
        queryKey: entityQueryKeys.list(EVENT_TYPE_ID, options),
        queryFn: ({ signal }: { signal: AbortSignal }) =>
          listEntities(EVENT_TYPE_ID, CalendarEventSchema, options, signal),
        enabled: allowed,
      };
    }),
  });
  if (!allowed || !definition) return null;

  const now = new Date();
  const range = { from: now, to: new Date(now.getTime() + DAYS * DAY_MS) };
  const events = new Map<string, Upcoming>();
  for (const list of lists) {
    for (const entity of list.data?.entities ?? []) {
      const [next] = expandOccurrences(entity.data, range);
      if (!next) continue;
      const provider = list.data?.providers.find(({ id }) => id === entity.providerId);
      const card = entityCard(definition, entity, locale, provider);
      if (card.shape !== 'event') continue;
      events.set(entityKey(entity), {
        id: entityKey(entity),
        at: next.start.getTime(),
        card: { ...card, start: next.start.toISOString() },
        open: () => {
          if (entity.url) window.location.assign(entity.url);
        },
      });
    }
  }
  const birthdays = birthdaysInRange(
    favourites.map((contact) => ({ contact, birthday: contact.data.birthday })),
    range,
    Intl.DateTimeFormat().resolvedOptions().timeZone,
  ).map(({ person: { contact }, start, year }): Upcoming => {
    const day = new Date(Date.UTC(year, start.getMonth(), start.getDate()))
      .toISOString()
      .slice(0, 10);
    return {
      id: `birthday:${entityKey(contact)}`,
      at: start.getTime(),
      card: {
        shape: 'event',
        type: EVENT_TYPE_ID,
        typeLabel: t.person.birthday,
        title: t.favourites.birthday(contactDisplayName(contact.data)),
        start: day,
        end: day,
        allDay: true,
      },
      open: () => navigate(personPath(contact)),
    };
  });
  const coming = [...events.values(), ...birthdays].sort((a, b) => a.at - b.at).slice(0, SHOWN);
  if (coming.length === 0) return null;
  return (
    <section className="pt-7">
      <GroupTitle>{t.favourites.upcoming}</GroupTitle>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-2 phone:grid-cols-2">
        {coming.map((event) => (
          <li key={event.id} className="grid min-w-0">
            <EventTile card={event.card} onOpen={event.open} />
          </li>
        ))}
      </ul>
    </section>
  );
}
