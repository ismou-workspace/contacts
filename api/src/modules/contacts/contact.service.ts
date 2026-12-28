import type {
  CoreActivityClient,
  CoreChangesClient,
  CoreStorageClient,
} from '@ismou-workspace/app-server';
import {
  CONTACT_TYPE_ID,
  type ContactFields,
  type ContactFieldsPatch,
  type ContactProvenance,
  contactSearchRank,
} from '@ismou-workspace/contacts-contracts';
import type { Avatar } from '@ismou-workspace/contracts';
import { normalizeImage } from '@ismou-workspace/server-kit/images';
import { HTTPException } from 'hono/http-exception';
import type { ContactRecord, ContactRepository } from './contact.repository';

/** How long a trashed contact can be restored. */
export const TRASH_KEPT_MS = 24 * 60 * 60 * 1000;

const notFound = () => new HTTPException(404, { message: 'Contact not found.' });
// Never a 404 for a trashed contact: the core would drop its shares.
const deleted = () => new HTTPException(409, { message: 'This contact was deleted.' });

const collator = new Intl.Collator(undefined, { sensitivity: 'base' });

const byName = (first: ContactRecord, second: ContactRecord) =>
  collator.compare(first.data.firstName, second.data.firstName) ||
  collator.compare(first.data.lastName, second.data.lastName);

export interface ContactServiceOptions {
  contacts: ContactRepository;
  /** Contact photos are public files of this app on the core storage. */
  storage: Pick<CoreStorageClient, 'upload' | 'delete'>;
  /** What changes beside the provider routes is reported for live updates. */
  changes: Pick<CoreChangesClient, 'entity'>;
  /** The labels drop their references to contacts that are gone for good. */
  labels: { forgetContacts(ownerId: string, contactIds: readonly string[]): void };
  /** Reports to the core's activity log (fire and forget). */
  activity?: Pick<CoreActivityClient, 'record'>;
}

/**
 * The contacts of each owner. Whoever acts (the owner, or someone a contact is shared with) was
 * let through by the core: the service only keeps every contact to its owner, and every
 * favourite to its reader.
 */
export function createContactService({
  contacts,
  storage,
  changes,
  labels,
  activity,
}: ContactServiceOptions) {
  /**
   * Drops a photo no contact shows any more. The contact is already saved: a core that fails to
   * delete only leaves an unreferenced file behind, which must not fail the request.
   */
  async function discardPhoto(avatar: Avatar): Promise<void> {
    if (avatar.kind === 'file') await storage.delete(avatar.fileId).catch(() => undefined);
  }

  function record(action: string, accountId: string, contactId: string): void {
    void activity?.record({ level: 'info', action, accountId, details: { contactId } });
  }

  /** A contact that exists and is out of the trash. */
  function getContact(ownerId: string, contactId: string): ContactRecord {
    const contact = contacts.find(ownerId, contactId);
    if (!contact) throw notFound();
    if (contact.deletedAt) throw deleted();
    return contact;
  }

  /** What follows contacts gone for good: their label references and their photos. */
  async function forget(ownerId: string, gone: readonly ContactRecord[]): Promise<void> {
    if (gone.length === 0) return;
    labels.forgetContacts(
      ownerId,
      gone.map((contact) => contact.id),
    );
    await Promise.all(gone.map((contact) => discardPhoto(contact.data.avatar)));
  }

  /** Deletes for good what was trashed before `before`, and tells the pages. */
  async function purgeTrashed(before: Date, ownerId?: string): Promise<ContactRecord[]> {
    const purged = contacts.deleteTrashed(before, ownerId);
    for (const [owner, gone] of Map.groupBy(purged, (contact) => contact.ownerId)) {
      for (const { id } of gone) {
        void changes.entity({
          type: CONTACT_TYPE_ID,
          ownerId: owner,
          id,
          change: 'deleted',
          parentId: null,
        });
      }
      await forget(owner, gone);
    }
    return purged;
  }

  /** Tells the pages of many changes at once: too many to name. */
  function reportMany(ownerId: string, change: 'created' | 'deleted'): void {
    void changes.entity({ type: CONTACT_TYPE_ID, ownerId, id: null, change, parentId: null });
  }

  return {
    getContact,
    purgeTrashed,

    /** The contacts of an import, without their photos. */
    createImported(
      ownerId: string,
      createdBy: ContactProvenance,
      importId: string,
      fields: readonly ContactFields[],
    ): ContactRecord[] {
      const made = contacts.createImported(ownerId, createdBy, importId, fields);
      reportMany(ownerId, 'created');
      return made;
    },

    listByImport: (ownerId: string, importId: string) => contacts.listByImport(ownerId, importId),

    /** Deletes for good what an import made. */
    async deleteByImport(ownerId: string, importId: string): Promise<void> {
      const gone = contacts.deleteByImport(ownerId, importId);
      reportMany(ownerId, 'deleted');
      await forget(ownerId, gone);
    },

    forgetImports: (before: Date) => contacts.forgetImports(before),

    /** What the owner keeps here, its trash included in `bytes`. */
    usage(ownerId: string): { bytes: number; trashBytes: number } {
      let bytes = 0;
      let trashBytes = 0;
      for (const size of contacts.sizesByOwner(ownerId)) {
        bytes += size.bytes;
        if (size.trashed) trashBytes += size.bytes;
      }
      return { bytes, trashBytes };
    },

    /** Deletes the owner's trashed contacts at once. */
    async emptyTrash(ownerId: string): Promise<{ items: number; bytes: number }> {
      const { trashBytes } = this.usage(ownerId);
      // Just after now: what was trashed this very millisecond too.
      const purged = await purgeTrashed(new Date(Date.now() + 1), ownerId);
      return { items: purged.length, bytes: trashBytes };
    },

    /** By first name; with `search`, the matches, best first then by name. */
    list(ownerId: string, search?: string): ContactRecord[] {
      const all = contacts.listByOwner(ownerId);
      if (!search) return all.sort(byName);
      return all
        .flatMap((contact) => {
          const rank = contactSearchRank(contact.data, search);
          return rank === undefined ? [] : [{ contact, rank }];
        })
        .sort((first, second) => first.rank - second.rank || byName(first.contact, second.contact))
        .map(({ contact }) => contact);
    },

    /** `createdBy`: who created it, through which app, kept for the contact's life. */
    create(ownerId: string, createdBy: ContactProvenance, fields: ContactFields): ContactRecord {
      const contact = contacts.create(ownerId, { fields, createdBy });
      record('contacts:contact-created', createdBy.accountId, contact.id);
      return contact;
    },

    /** Changes what `patch` holds; the rest stays. */
    update(ownerId: string, contactId: string, patch: ContactFieldsPatch): ContactRecord {
      getContact(ownerId, contactId);
      const updated = contacts.update(ownerId, contactId, patch);
      if (!updated) throw notFound();
      return updated;
    },

    favoritesOf: (accountId: string) => contacts.favoritesOf(accountId),

    /** The reader's own favourite: it says whether it was one before. */
    star(ownerId: string, contactId: string, readerId: string, favorite: boolean): boolean {
      getContact(ownerId, contactId);
      const was = contacts.favoritesOf(readerId).has(contactId);
      contacts.setFavorite(contactId, readerId, favorite);
      // The platform reports nothing for what only needs `read`.
      void changes.entity({
        type: CONTACT_TYPE_ID,
        ownerId,
        id: contactId,
        change: 'updated',
        parentId: null,
      });
      return was;
    },

    trash(ownerId: string, contactId: string, actorId: string): void {
      getContact(ownerId, contactId);
      contacts.setDeletedAt(ownerId, contactId, new Date());
      record('contacts:contact-deleted', actorId, contactId);
    },

    /** Out of the trash; nothing changes for a contact that isn't in it. */
    restore(ownerId: string, contactId: string): ContactRecord {
      const contact = contacts.find(ownerId, contactId);
      if (!contact) throw notFound();
      if (!contact.deletedAt) return contact;
      const restored = contacts.setDeletedAt(ownerId, contactId, null);
      if (!restored) throw notFound();
      return restored;
    },

    /**
     * Stores the photo, normalised (a WebP of at most 512 px, without metadata), as a public file:
     * anyone holding its URL may display it.
     */
    async uploadPhoto(ownerId: string, contactId: string, photo: Blob): Promise<ContactRecord> {
      getContact(ownerId, contactId);
      const file = await normalizeImage(photo);
      const stored = await storage.upload({ file, visibility: 'public' });
      // Read again after the upload: the contact may be gone, or its photo replaced, meanwhile.
      const previous = contacts.find(ownerId, contactId);
      const updated =
        previous && contacts.updateAvatar(ownerId, contactId, `file:${stored.id}`, file.size);
      if (!previous || !updated) {
        await storage.delete(stored.id).catch(() => undefined);
        throw notFound();
      }
      await discardPhoto(previous.data.avatar);
      return updated;
    },

    /** Switches to the generated face of `seed` (picked by the person among previews). */
    async regenerateAvatar(
      ownerId: string,
      contactId: string,
      seed: string,
    ): Promise<ContactRecord> {
      const previous = getContact(ownerId, contactId);
      const updated = contacts.updateAvatar(ownerId, contactId, `generated:${seed}`, 0);
      if (!updated) throw notFound();
      await discardPhoto(previous.data.avatar);
      return updated;
    },

    /** Deletes for good. `actorId`: the account deleting it, for the activity log. */
    async delete(ownerId: string, contactId: string, actorId: string): Promise<void> {
      const gone = contacts.delete(ownerId, contactId);
      if (!gone) throw notFound();
      if (!gone.deletedAt) record('contacts:contact-deleted', actorId, contactId);
      await forget(ownerId, [gone]);
    },

    /**
     * A deleted account: everything it owned, with its photos, and its favourites on the
     * contacts of others. The labels see to their own references.
     */
    async deleteOwnedBy(accountId: string): Promise<void> {
      contacts.deleteFavoritesOf(accountId);
      const gone = contacts.deleteByOwner(accountId);
      await Promise.all(gone.map((contact) => discardPhoto(contact.data.avatar)));
    },
  };
}

export type ContactService = ReturnType<typeof createContactService>;
