import { useSourceFilter } from '@ismou-workspace/app-react';
import type { FilterTagsProps, MenuItem } from '@ismou-workspace/ui';
import {
  BuildingsIcon,
  ClockIcon,
  CopyIcon,
  DownloadSimpleIcon,
  MagnifyingGlassIcon,
  TagIcon,
  TextAaIcon,
  UploadSimpleIcon,
  UserPlusIcon,
} from '@phosphor-icons/react';
import { useSearchParams } from 'react-router';
import { CONTACT_WEB_PARAMS } from '../../app.paths';
import { useMessages } from '../../translations';
import type { ContactEntity } from '../contacts/contact-entity';
import { isRecent, labelsOf, matches } from '../contacts/contact-groups';
import { useExportContacts } from '../contacts/export-contacts';
import { useContacts } from '../contacts/use-contacts';
import { usePreferences } from '../contacts/use-preferences';
import { useLabels } from '../labels/use-labels';
import { useContactsDialogs } from '../shell/contacts-dialogs';
import type { Arrangement } from './contact-rows';

export const SHOWS = ['recent', 'shared', 'unlabelled'] as const;
export type Show = (typeof SHOWS)[number];
type Sort = 'name' | 'recent' | 'company';

/**
 * How a list is looked at, from the address: what is searched, shown and sorted; `Display`'s
 * lines and the pills of what hides things.
 */
export function useListView(listed: readonly ContactEntity[]) {
  const t = useMessages();
  const data = useContacts();
  const { labels } = useLabels();
  const { sortBy } = usePreferences();
  const [params, setParams] = useSearchParams();
  const dialogs = useContactsDialogs();
  const exportContacts = useExportContacts();
  const source = useSourceFilter(data.sources, 'contacts');

  const search = params.get(CONTACT_WEB_PARAMS.search)?.trim() ?? '';
  const show = SHOWS.find((value) => value === params.get(CONTACT_WEB_PARAMS.show));
  const asked = params.get(CONTACT_WEB_PARAMS.sort);
  const sort: Sort = asked === 'recent' || asked === 'company' ? asked : 'name';

  const set = (name: string, value: string | undefined) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(name, value);
        else next.delete(name);
        return next;
      },
      { replace: true },
    );
  const clearSearch = () => set(CONTACT_WEB_PARAMS.search, undefined);

  const inSource = listed.filter(source.shows);
  const contacts = inSource
    .filter((contact) => matches(contact, search, labels))
    .filter((contact) => {
      if (show === 'recent') return isRecent(contact);
      if (show === 'shared') return contact.access.via !== null;
      return show !== 'unlabelled' || labelsOf(labels, contact).length === 0;
    });

  const showLabels: Record<Show, string> = {
    recent: t.list.recent,
    shared: t.list.shared,
    unlabelled: t.list.unlabelled,
  };
  const showIcons = { recent: ClockIcon, shared: UserPlusIcon, unlabelled: TagIcon };
  const sorts = [
    {
      id: 'name',
      label: sortBy === 'last-name' ? t.list.lastName : t.list.firstName,
      icon: TextAaIcon,
    },
    { id: 'recent', label: t.list.added, icon: ClockIcon },
    { id: 'company', label: t.list.company, icon: BuildingsIcon },
  ] as const;
  const items: MenuItem[] = [
    ...source.items,
    { heading: t.list.showOnly },
    ...SHOWS.map(
      (value): MenuItem => ({
        id: `show:${value}`,
        label: showLabels[value],
        icon: showIcons[value],
        checked: show === value,
        onSelect: () => set(CONTACT_WEB_PARAMS.show, show === value ? undefined : value),
      }),
    ),
    { heading: t.list.sortBy },
    ...sorts.map(
      (option): MenuItem => ({
        id: `sort:${option.id}`,
        label: option.label,
        icon: option.icon,
        checked: sort === option.id,
        onSelect: () => set(CONTACT_WEB_PARAMS.sort, option.id === 'name' ? undefined : option.id),
      }),
    ),
    'line',
    {
      id: 'duplicates',
      label: t.list.duplicates,
      icon: CopyIcon,
      onSelect: () => dialogs.duplicates(),
    },
    {
      id: 'import',
      label: t.list.import,
      icon: UploadSimpleIcon,
      onSelect: dialogs.importContacts,
    },
    {
      id: 'export',
      label: t.list.exportAll,
      icon: DownloadSimpleIcon,
      onSelect: () => void exportContacts(inSource),
    },
  ];
  const tags: FilterTagsProps['tags'] = [
    ...(search
      ? [
          {
            id: 'search',
            label: `“${search}”`,
            icon: MagnifyingGlassIcon,
            onRemove: clearSearch,
          },
        ]
      : []),
    ...(show
      ? [
          {
            id: 'show',
            label: showLabels[show],
            icon: showIcons[show],
            onRemove: () => set(CONTACT_WEB_PARAMS.show, undefined),
          },
        ]
      : []),
  ];
  const arrangement: Arrangement =
    show === 'shared' ? 'shared' : show === 'recent' || sort === 'recent' ? 'recent' : sort;

  return {
    contacts,
    search,
    show,
    arrangement,
    items,
    tags,
    active: source.active || !!show,
    clearSearch,
  };
}
