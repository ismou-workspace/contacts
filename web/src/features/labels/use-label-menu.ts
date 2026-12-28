import type { Label } from '@ismou-workspace/contacts-contracts/api';
import type { MenuItem } from '@ismou-workspace/ui';
import { PencilSimpleIcon, TrashIcon } from '@phosphor-icons/react';
import { useCallback } from 'react';
import { useMessages } from '../../translations';
import { useContactsDialogs } from '../shell/contacts-dialogs';
import { useLabelActions } from './use-labels';

/** What a label offers: renaming and deleting. */
export function useLabelMenu() {
  const t = useMessages();
  const dialogs = useContactsDialogs();
  const { remove } = useLabelActions();
  return useCallback(
    (label: Label, onDeleted?: () => void): MenuItem[] => [
      {
        id: 'edit-label',
        label: t.labels.edit,
        icon: PencilSimpleIcon,
        onSelect: () => dialogs.editLabel(label),
      },
      {
        id: 'delete-label',
        label: t.labels.delete,
        icon: TrashIcon,
        danger: true,
        onSelect: () => {
          onDeleted?.();
          void remove(label);
        },
      },
    ],
    [t, dialogs, remove],
  );
}
