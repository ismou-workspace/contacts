import { useUndoable } from '@ismou-workspace/app-react';
import { Button, Dialog, PhotoPicker } from '@ismou-workspace/ui';
import { useEffect, useState } from 'react';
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

/** What is chosen and not yet saved: a picture, a new face, or none. */
type Draft =
  | { kind: 'file'; file: File; url: string }
  | { kind: 'face'; seed: string }
  | { kind: 'remove'; seed: string };

/** A contact's photo: another one, a face, or none. Nothing changes until Save. */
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
  const [draft, setDraft] = useState<Draft>();
  const { avatar } = contact.data;

  // The picture chosen is previewed from a local address, freed once it is replaced or left.
  useEffect(
    () => () => {
      if (draft?.kind === 'file') URL.revokeObjectURL(draft.url);
    },
    [draft],
  );

  /** Makes the change; true when it was made. */
  async function change(work: () => Promise<void>, message: string): Promise<boolean> {
    if (busy) return false;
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
      return true;
    } catch (error) {
      fail(error, t.photo.failed);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!draft) return;
    const saved =
      draft.kind === 'file'
        ? await change(() => operations.setPhoto(contact, draft.file), t.toasts.photoUpdated)
        : draft.kind === 'face'
          ? await change(() => operations.setFace(contact, draft.seed), t.toasts.photoUpdated)
          : await change(() => operations.setFace(contact, draft.seed), t.toasts.photoRemoved);
    if (saved) onClose();
  }

  // What the picker shows: the draft while there is one, else what the contact has.
  const shown =
    draft?.kind === 'file'
      ? { photo: draft.url }
      : draft
        ? { seed: draft.seed }
        : avatar.kind === 'file'
          ? { photo: avatar.url }
          : { seed: avatar.seed };

  return (
    <Dialog
      open
      wide
      onClose={onClose}
      title={t.photo.title}
      actions={
        <>
          <Button onClick={onClose}>{t.common.cancel}</Button>
          <Button variant="ink" onClick={() => void save()} disabled={!draft} busy={busy}>
            {t.common.save}
          </Button>
        </>
      }
    >
      <PhotoPicker
        name={contactDisplayName(contact.data)}
        {...shown}
        onUpload={(file) => setDraft({ kind: 'file', file, url: URL.createObjectURL(file) })}
        onFace={() => setDraft({ kind: 'face', seed: newSeed() })}
        onRemove={() => setDraft({ kind: 'remove', seed: newSeed() })}
      />
    </Dialog>
  );
}
