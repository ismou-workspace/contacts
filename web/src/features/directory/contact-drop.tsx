import { entityKey } from '@ismou-workspace/app-react';
import { DragArea, DropBar, type DropPlace, type Held, useHeld } from '@ismou-workspace/ui';
import { StarIcon, TagIcon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { useMessages } from '../../translations';
import type { ContactEntity } from '../contacts/contact-entity';
import { holds } from '../contacts/contact-groups';
import { useContactOperations } from '../contacts/use-contact-operations';
import { useLabelActions, useLabels } from '../labels/use-labels';

const FAVOURITES = 'favourites';
/** The bar holds this many labels beside the favourites. */
const LABEL_PLACES = 6;

/** The chosen rows when the held one is among them, else the held one alone. */
function heldContacts(
  held: Held,
  contacts: readonly ContactEntity[],
  chosen: readonly ContactEntity[],
) {
  if (chosen.some((contact) => entityKey(contact) === held.id)) return chosen;
  return contacts.filter((contact) => entityKey(contact) === held.id);
}

/** Rows held and dropped on the favourites or a label. */
export function ContactDrag({
  contacts,
  chosen,
  onDropped,
  children,
}: {
  contacts: readonly ContactEntity[];
  chosen: readonly ContactEntity[];
  onDropped: () => void;
  children: ReactNode;
}) {
  const operations = useContactOperations();
  const { labels } = useLabels();
  const { apply } = useLabelActions();
  return (
    <DragArea
      onDrop={(held, place) => {
        const dropped = heldContacts(held, contacts, chosen);
        onDropped();
        const label = labels.find((candidate) => candidate.id === place);
        if (label) void apply(label, dropped, true);
        else if (place === FAVOURITES) void operations.star(dropped, true);
      }}
    >
      {children}
    </DragArea>
  );
}

/** While a row is held, the bar is its destinations. `undefined` otherwise. */
export function useDropBar(
  contacts: readonly ContactEntity[],
  chosen: readonly ContactEntity[],
): ReactNode {
  const t = useMessages();
  const held = useHeld();
  const { labels } = useLabels();
  if (!held) return undefined;
  const dragged = heldContacts(held, contacts, chosen);
  const places: DropPlace[] = [
    {
      id: FAVOURITES,
      label: t.drop.favourites,
      icon: StarIcon,
      here: dragged.every((contact) => contact.data.favorite),
    },
    ...labels.slice(0, LABEL_PLACES).map((label) => ({
      id: label.id,
      label: label.name,
      icon: TagIcon,
      here: dragged.every((contact) => holds(label, contact)),
    })),
  ];
  return <DropBar places={places} />;
}
