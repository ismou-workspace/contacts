import { useUndoable } from '@ismou-workspace/app-react';
import {
  type ContactPatch,
  contactInputOf,
  mergeContacts,
} from '@ismou-workspace/contacts-contracts';
import { useMessages } from '../../translations';
import { contactDisplayName } from '../contacts/contact-display-name';
import type { ContactEntity } from '../contacts/contact-entity';
import { patchFrom } from '../contacts/contact-form';
import { labelsOf } from '../contacts/contact-groups';
import { useContactOperations, useFailure } from '../contacts/use-contact-operations';
import { providerOf, useContacts } from '../contacts/use-contacts';
import { useLabelActions, useLabels } from '../labels/use-labels';

/**
 * Makes one of two: the survivor takes the other's details, labels and favourite, then the other
 * goes. A failure before that puts the survivor back.
 */
export function useMerge() {
  const t = useMessages();
  const operations = useContactOperations();
  const { providers } = useContacts();
  const { labels } = useLabels();
  const { apply } = useLabelActions();
  const { done } = useUndoable();
  const fail = useFailure();

  return async (survivor: ContactEntity, other: ContactEntity): Promise<boolean> => {
    const { input, complete } = mergeContacts(survivor.data, other.data);
    if (!complete) {
      done({ message: t.duplicates.tooMany });
      return false;
    }
    const change = patchFrom(survivor.data, input);
    const before = Object.fromEntries(
      Object.keys(change).map((key) => [
        key,
        contactInputOf(survivor.data)[key as keyof ContactPatch],
      ]),
    ) as ContactPatch;
    const taken = labelsOf(labels, other).filter(
      (label) => !labelsOf(labels, survivor).includes(label),
    );
    const starred = other.data.favorite && !survivor.data.favorite;
    const putBack = async () => {
      if (Object.keys(before).length > 0) await operations.patch(survivor, before);
      for (const label of taken) await apply(label, [survivor], false);
      if (starred)
        await operations.star([{ ...survivor, data: { ...survivor.data, favorite: true } }], false);
    };
    try {
      if (Object.keys(change).length > 0) await operations.patch(survivor, change);
      for (const label of taken) await apply(label, [survivor], true);
      if (starred) await operations.star([survivor], true);
      await takePhoto(survivor, other);
      const restore = await operations.removeOne(other, providerOf(providers, other));
      await operations.refresh();
      done({
        message: t.toasts.merged(contactDisplayName(other.data), contactDisplayName(survivor.data)),
        ...(restore && {
          undo: async () => {
            await restore();
            await putBack();
            await operations.refresh();
          },
        }),
      });
      return true;
    } catch (error) {
      await putBack().catch(() => undefined);
      fail(error, t.duplicates.failed);
      return false;
    }
  };

  /** A survivor without a photo takes the other's, where its source takes photos. */
  async function takePhoto(survivor: ContactEntity, other: ContactEntity) {
    const takes = providerOf(providers, survivor)?.operations.includes('photo');
    if (survivor.data.avatar.kind === 'file' || other.data.avatar.kind !== 'file' || !takes) return;
    const response = await fetch(other.data.avatar.url).catch(() => null);
    if (response?.ok) await operations.setPhoto(survivor, await response.blob());
  }
}
