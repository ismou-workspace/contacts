import { isHomeSource, useAppSession, useOpenBar } from '@ismou-workspace/app-react';
import type { Action, MenuItem } from '@ismou-workspace/ui';
import {
  DownloadSimpleIcon,
  EnvelopeSimpleIcon,
  FolderSimpleIcon,
  StarIcon,
  TagIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import { useMessages } from '../../translations';
import { pageEntity } from '../bar/page-entity';
import { useMailUrl } from '../contacts/contact-actions';
import type { ContactEntity } from '../contacts/contact-entity';
import { useExportContacts } from '../contacts/export-contacts';
import { useContactAbilities } from '../contacts/use-contact-abilities';
import { useContactOperations } from '../contacts/use-contact-operations';
import { providerOf, useContacts } from '../contacts/use-contacts';
import { useLabelItems } from '../labels/label-menu';
import { useContactsDialogs } from '../shell/contacts-dialogs';

/** What a `SelectionBar` does with the chosen contacts, and how Artemis is asked about them. */
export function useSelectionActions(chosen: readonly ContactEntity[], clear: () => void) {
  const t = useMessages();
  const { appId } = useAppSession();
  const { providers, sources } = useContacts();
  const abilitiesOf = useContactAbilities();
  const operations = useContactOperations();
  const exportContacts = useExportContacts();
  const labelItems = useLabelItems();
  const dialogs = useContactsDialogs();
  const mailUrl = useMailUrl();
  const openBar = useOpenBar();

  const abilities = chosen.map((contact) => abilitiesOf(contact, providerOf(providers, contact)));
  const addresses = chosen.flatMap((contact) => contact.data.emails[0]?.address ?? []);
  const movable = chosen.filter(
    (_, index) => !abilities[index]?.received && abilities[index]?.remove,
  );
  const moves: MenuItem[] = sources
    .filter((source) =>
      movable.some(
        (contact) =>
          contact.providerId !== source.providerId || (contact.place ?? null) !== source.placeId,
      ),
    )
    .map((source) => ({
      id: source.key,
      label: isHomeSource(source, appId) ? t.form.home : source.name,
      ...(!source.writable && { disabled: t.actions.readOnlyAccess }),
      onSelect: () => {
        dialogs.move(movable, source);
        clear();
      },
    }));
  const allFavourites = chosen.every((contact) => contact.data.favorite);

  const actions: Action[] = [
    {
      id: 'favourite',
      label: allFavourites ? t.actions.removeFavourite : t.actions.addFavourite,
      icon: StarIcon,
      onAct: () => {
        clear();
        return operations.star(chosen, !allFavourites);
      },
    },
    {
      id: 'labels',
      label: t.actions.labels,
      icon: TagIcon,
      onAct: () => {},
      items: labelItems(chosen),
    },
    ...(abilities.some(({ remove }) => remove !== null && remove !== 'leave')
      ? [
          {
            id: 'delete',
            label: t.actions.delete,
            icon: TrashIcon,
            danger: true,
            onAct: () => {
              clear();
              const [one] = chosen;
              if (chosen.length === 1 && one && abilities[0]?.received) return dialogs.leave(one);
              return operations.remove(chosen);
            },
          },
        ]
      : []),
    ...(moves.length > 0
      ? [
          {
            id: 'move',
            label: t.actions.moveTo,
            icon: FolderSimpleIcon,
            onAct: () => {},
            items: moves,
          },
        ]
      : []),
    {
      id: 'export',
      label: t.actions.export,
      icon: DownloadSimpleIcon,
      onAct: () => exportContacts(chosen),
    },
    // Behind the bar's dots with Ask Artemis: the bar keeps four.
    ...(addresses.length > 0
      ? [
          {
            id: 'email',
            label: t.actions.email,
            icon: EnvelopeSimpleIcon,
            onAct: () => window.location.assign(mailUrl(...addresses)),
          },
        ]
      : []),
  ];

  const ask = () =>
    openBar({
      mode: 'ask',
      attach: chosen.slice(0, 20).map((contact) => pageEntity(contact, true)),
    });

  return { actions, ask };
}
