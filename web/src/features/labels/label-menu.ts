import type { MenuItem } from '@ismou-workspace/ui';
import { MinusIcon, PlusIcon, TagIcon } from '@phosphor-icons/react';
import { useCallback } from 'react';
import { useMessages } from '../../translations';
import type { ContactEntity } from '../contacts/contact-entity';
import { useContactsDialogs } from '../shell/contacts-dialogs';
import { carried, useLabelActions, useLabels } from './use-labels';

/** The picker of labels for contacts: a tick per label, half when only some have it. */
export function useLabelItems() {
  const t = useMessages();
  const { labels } = useLabels();
  const { apply } = useLabelActions();
  const dialogs = useContactsDialogs();
  return useCallback(
    (contacts: readonly ContactEntity[]): MenuItem[] => [
      { heading: t.labels.heading },
      ...labels.map((label): MenuItem => {
        const state = carried(label, contacts);
        return {
          id: label.id,
          label: label.name,
          icon: state === 'some' ? MinusIcon : TagIcon,
          checked: state === 'all',
          onSelect: () => void apply(label, contacts, state !== 'all'),
        };
      }),
      {
        id: 'new-label',
        label: t.labels.new,
        icon: PlusIcon,
        onSelect: () => dialogs.editLabel(undefined, contacts),
      },
    ],
    [t, labels, apply, dialogs],
  );
}
