import { isHomeSource, useAppSession } from '@ismou-workspace/app-react';
import { CORE_PROTOCOL_PATHS } from '@ismou-workspace/contracts';
import type { MenuItem } from '@ismou-workspace/ui';
import {
  ArrowSquareOutIcon,
  DownloadSimpleIcon,
  EnvelopeSimpleIcon,
  FolderSimpleIcon,
  ImageIcon,
  PencilSimpleIcon,
  PhoneIcon,
  StarIcon,
  TagIcon,
  TrashIcon,
  UserPlusIcon,
  UsersIcon,
  XIcon,
} from '@phosphor-icons/react';
import { useCallback } from 'react';
import { useMessages } from '../../translations';
import { useLabelItems } from '../labels/label-menu';
import { useContactsDialogs } from '../shell/contacts-dialogs';
import type { ContactEntity } from './contact-entity';
import { useExportContacts } from './export-contacts';
import { useContactAbilities } from './use-contact-abilities';
import { useContactOperations } from './use-contact-operations';
import { providerOf, useContacts } from './use-contacts';

/** Where writing to an address goes: the core opens it with whatever mail there is. */
export function useMailUrl() {
  const { coreUrl } = useAppSession();
  return useCallback(
    (...addresses: string[]) => {
      const url = new URL(CORE_PROTOCOL_PATHS.open, coreUrl);
      url.searchParams.set('url', `mailto:${addresses.join(',')}`);
      return url.href;
    },
    [coreUrl],
  );
}

export const callUrl = (number: string) => `tel:${number.replace(/[^\d+*#]/g, '')}`;

/** The menu of a contact: one list, for the row, the page and the rest. */
export function useContactMenu() {
  const t = useMessages();
  const { appId } = useAppSession();
  const { providers, sources } = useContacts();
  const abilitiesOf = useContactAbilities();
  const operations = useContactOperations();
  const exportContacts = useExportContacts();
  const labelItems = useLabelItems();
  const dialogs = useContactsDialogs();
  const mailUrl = useMailUrl();

  return useCallback(
    (contact: ContactEntity, { onPage = false }: { onPage?: boolean } = {}): MenuItem[] => {
      const provider = providerOf(providers, contact);
      const abilities = abilitiesOf(contact, provider);
      const [email] = contact.data.emails;
      const [phone] = contact.data.phones;
      const { favorite, avatar } = contact.data;
      const own = sources.filter(
        (source) =>
          source.providerId !== contact.providerId || (contact.place ?? null) !== source.placeId,
      );
      const moves =
        !abilities.received && abilities.remove && own.length > 0
          ? own.map(
              (source): MenuItem => ({
                id: `move:${source.key}`,
                label: isHomeSource(source, appId) ? t.form.home : source.name,
                ...(!source.writable && { disabled: t.actions.readOnlyAccess }),
                onSelect: () => dialogs.move([contact], source),
              }),
            )
          : [];
      const items: (MenuItem | false)[] = [
        abilities.edit && {
          id: 'edit',
          label: t.actions.edit,
          icon: PencilSimpleIcon,
          shortcut: 'E',
          onSelect: () => dialogs.editContact(contact),
        },
        // The page shows these at its head.
        !onPage &&
          !!email && {
            id: 'email',
            label: t.actions.email,
            icon: EnvelopeSimpleIcon,
            onSelect: () => window.location.assign(mailUrl(email.address)),
          },
        !onPage &&
          !!phone && {
            id: 'call',
            label: t.actions.call,
            icon: PhoneIcon,
            onSelect: () => window.location.assign(callUrl(phone.number)),
          },
        !onPage &&
          abilities.star && {
            id: 'favourite',
            label: favorite ? t.actions.removeFavourite : t.actions.addFavourite,
            icon: StarIcon,
            onSelect: () => void operations.star([contact], !favorite),
          },
        !onPage && {
          id: 'labels',
          label: t.actions.labels,
          icon: TagIcon,
          items: labelItems([contact]),
        },
        abilities.photo && {
          id: 'photo',
          label: avatar.kind === 'file' ? t.actions.changePhoto : t.actions.addPhoto,
          icon: ImageIcon,
          onSelect: () => dialogs.photo(contact),
        },
        abilities.share && {
          id: 'share',
          label: abilities.received ? t.actions.access : t.actions.share,
          icon: abilities.received ? UsersIcon : UserPlusIcon,
          onSelect: () => dialogs.share(contact),
        },
        !!(provider?.external && contact.url) && {
          id: 'open',
          label: t.actions.openIn(provider?.name ?? ''),
          icon: ArrowSquareOutIcon,
          onSelect: () => window.open(contact.url ?? '', '_blank', 'noopener'),
        },
        moves.length > 0 && {
          id: 'move',
          label: t.actions.moveTo,
          icon: FolderSimpleIcon,
          items: moves,
        },
        {
          id: 'export',
          label: t.actions.export,
          icon: DownloadSimpleIcon,
          onSelect: () => void exportContacts([contact]),
        },
      ];
      const shown = items.filter((item): item is MenuItem => !!item);
      if (abilities.remove === 'leave') {
        shown.push('line', {
          id: 'remove',
          label: t.actions.removeMine,
          icon: XIcon,
          danger: true,
          onSelect: () => dialogs.leave(contact),
        });
      } else if (abilities.remove) {
        shown.push('line', {
          id: 'delete',
          label: t.actions.delete,
          icon: TrashIcon,
          danger: true,
          onSelect: () => void operations.remove([contact]),
        });
      }
      return shown;
    },
    [
      providers,
      sources,
      abilitiesOf,
      operations,
      exportContacts,
      labelItems,
      dialogs,
      mailUrl,
      appId,
      t,
    ],
  );
}
