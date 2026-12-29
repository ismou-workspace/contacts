import { entityKey, usePageContext } from '@ismou-workspace/app-react';
import { SelectionBar } from '@ismou-workspace/ui';
import type { ReactNode } from 'react';
import { pageEntity } from '../bar/page-entity';
import type { ContactEntity } from '../contacts/contact-entity';
import { ContactDrag, useDropBar } from './contact-drop';
import { type Arrangement, ContactRows } from './contact-rows';
import { useSelectionActions } from './selection-actions';
import { useListSelection } from './use-selection';

/** How many of the contacts shown the bar is told about. */
const TOLD = 100;

/**
 * A list of contacts with all it does: choosing, the bar of the selection, dragging onto labels,
 * the keys. The page is given the bar that takes the place of its own.
 */
export function ContactList({
  contacts,
  arrangement,
  flat,
  children,
}: {
  contacts: readonly ContactEntity[];
  arrangement?: Arrangement;
  flat?: boolean;
  children: (parts: { list: ReactNode; instead: ReactNode }) => ReactNode;
}) {
  const { selection, chosen } = useListSelection(contacts);
  usePageContext({
    entities: contacts
      .slice(0, TOLD)
      .map((contact) => pageEntity(contact, selection.selected.has(entityKey(contact)))),
  });
  return (
    <ContactDrag contacts={contacts} chosen={chosen} onDropped={selection.clear}>
      <Parts
        contacts={contacts}
        chosen={chosen}
        clear={selection.clear}
        selectAll={() => selection.select(contacts.map(entityKey))}
      >
        {(instead) =>
          children({
            list: (
              <ContactRows
                contacts={contacts}
                selection={selection}
                {...(arrangement && { arrangement })}
                {...(flat && { flat })}
              />
            ),
            instead,
          })
        }
      </Parts>
    </ContactDrag>
  );
}

/** Inside the drag area, which says what is held. */
function Parts({
  contacts,
  chosen,
  clear,
  selectAll,
  children,
}: {
  contacts: readonly ContactEntity[];
  chosen: readonly ContactEntity[];
  clear: () => void;
  selectAll: () => void;
  children: (instead: ReactNode) => ReactNode;
}) {
  const drop = useDropBar(contacts, chosen);
  const { actions, ask } = useSelectionActions(chosen, clear);
  const instead =
    drop ??
    (chosen.length > 0 ? (
      <SelectionBar
        count={chosen.length}
        actions={actions}
        onSelectAll={selectAll}
        onAskArtemis={ask}
        onDone={clear}
      />
    ) : undefined);
  return children(instead);
}
