import { useUndoable } from '@ismou-workspace/app-react';
import { Button, Dialog, PhotoPicker } from '@ismou-workspace/ui';
import { useState } from 'react';
import { useMessages } from '../../translations';
import { contactDisplayName } from '../contacts/contact-display-name';
import type { ContactEntity } from '../contacts/contact-entity';
import { newSeed, useContactOperations, useFailure } from '../contacts/use-contact-operations';
import { useContact } from '../contacts/use-contacts';

/** The photo a contact has, kept in memory so that Undo can send it again. */
async function bytesOf({ data }: ContactEntity): Promise<Blob | undefined> {
  if (data.avatar.kind !== 'file') return undefined;
  const response = await fetch(data.avatar.url).catch(() => null);
  return response?.ok ? response.blob() : undefined;
}

/** A contact's photo: another one, a face, or none. */
export function PhotoDialog({
  contact: opened,
  onClose,
}: {
  contact: ContactEntity;
  onClose: () => void;
}) {
  const t = useMessages();
  const { contact = opened } = useContact({
    providerId: opened.providerId,
    ownerId: opened.ownerId,
    contactId: opened.id,
  });
  const operations = useContactOperations();
  const fail = useFailure();
  const { done } = useUndoable();
  const [busy, setBusy] = useState(false);
  const { avatar } = contact.data;

  async function change(work: () => Promise<void>, message: string) {
    if (busy) return;
    setBusy(true);
    try {
      const previous = await bytesOf(contact);
      const before = avatar;
      await work();
      done({
        message,
        undo: async () => {
          if (previous) await operations.setPhoto(contact, previous);
          else if (before.kind === 'generated') await operations.setFace(contact, before.seed);
        },
      });
    } catch (error) {
      fail(error, t.photo.failed);
    }
    setBusy(false);
  }

  return (
    <Dialog
      open
      wide
      onClose={onClose}
      title={t.photo.title}
      actions={<Button onClick={onClose}>{t.common.close}</Button>}
    >
      <PhotoPicker
        name={contactDisplayName(contact.data)}
        {...(avatar.kind === 'file' ? { photo: avatar.url } : { seed: avatar.seed })}
        onUpload={(file) =>
          void change(() => operations.setPhoto(contact, file), t.toasts.photoUpdated)
        }
        onFace={() =>
          void change(() => operations.setFace(contact, newSeed()), t.toasts.photoUpdated)
        }
        onRemove={() =>
          void change(() => operations.setFace(contact, newSeed()), t.toasts.photoRemoved)
        }
      />
    </Dialog>
  );
}
