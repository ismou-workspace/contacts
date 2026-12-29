import type { EntityCard } from '@ismou-workspace/contracts';
import { useFormatLocale } from '@ismou-workspace/translations/react';
import { Event } from '@ismou-workspace/ui';

export type EventCard = Extract<EntityCard, { shape: 'event' }>;

/** An event of another app, drawn from its own view: its title and when, on its tint. */
export function EventTile({ card, onOpen }: { card: EventCard; onOpen: () => void }) {
  const locale = useFormatLocale();
  // A day alone has no time zone: written as it is read.
  const day = /^\d{4}-\d{2}-\d{2}$/.test(card.start) || card.allDay;
  const when = new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(day ? { timeZone: card.timeZone ?? 'UTC' } : { hour: '2-digit', minute: '2-digit' }),
  }).format(new Date(card.start));
  return <Event title={card.title} detail={when} tint={card.tint ?? 'mint'} onOpen={onOpen} />;
}
