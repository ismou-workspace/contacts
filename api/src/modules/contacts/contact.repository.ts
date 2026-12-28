import {
  type Contact,
  type ContactFields,
  type ContactFieldsPatch,
  type ContactProvenance,
  contactFullName,
} from '@ismou-workspace/contacts-contracts';
import { type AvatarReference, parseAvatarReference } from '@ismou-workspace/contracts';
import { and, eq, isNotNull, isNull, lt, type SQL } from 'drizzle-orm';
import type { ContactsDatabase } from '../../database/contacts-database';
import { contactFavorites, contacts } from './contact.entity';

/** Turns a file id of the core storage into its public URL. */
export type FileUrlResolver = (fileId: string) => string;

/** A stored contact: its data, with what the envelope carries around it. */
export interface ContactRecord {
  id: string;
  ownerId: string;
  /** `favorite` is the reader's: `false` until whoever answers for a reader sets it. */
  data: Contact;
  createdAt: string;
  updatedAt: string;
  /** In the trash since then. */
  deletedAt: Date | null;
}

export interface NewContact {
  fields: ContactFields;
  createdBy: ContactProvenance;
}

/** Every read is scoped to one owner: a contact of another owner is indistinguishable from none. */
export function createContactRepository(
  database: ContactsDatabase,
  resolveFileUrl: FileUrlResolver,
) {
  const toRecord = ({
    id,
    ownerId,
    avatar,
    photoBytes: _photoBytes,
    importId: _importId,
    createdByAccountId,
    createdByAppId,
    createdAt,
    updatedAt,
    deletedAt,
    ...fields
  }: typeof contacts.$inferSelect): ContactRecord => ({
    id,
    ownerId,
    data: {
      ...fields,
      fullName: contactFullName(fields),
      favorite: false,
      avatar: parseAvatarReference(avatar, resolveFileUrl),
      createdBy: { accountId: createdByAccountId, appId: createdByAppId },
    },
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
    deletedAt,
  });

  const ofOwner = (ownerId: string, where?: SQL) => and(eq(contacts.ownerId, ownerId), where);

  const select = (where: SQL | undefined) =>
    database.select().from(contacts).where(where).all().map(toRecord);

  /** Changes one contact; `undefined` when the owner has no such contact. */
  function change(
    ownerId: string,
    contactId: string,
    values: Partial<typeof contacts.$inferInsert>,
  ): ContactRecord | undefined {
    const row = database
      .update(contacts)
      .set(values)
      .where(ofOwner(ownerId, eq(contacts.id, contactId)))
      .returning()
      .get();
    return row && toRecord(row);
  }

  const remove = (where: SQL | undefined) =>
    database.delete(contacts).where(where).returning().all().map(toRecord);

  return {
    /** The owner's contacts out of the trash, in no particular order. */
    listByOwner(ownerId: string): ContactRecord[] {
      return select(ofOwner(ownerId, isNull(contacts.deletedAt)));
    },

    /** Trashed contacts too. */
    find(ownerId: string, contactId: string): ContactRecord | undefined {
      return select(ofOwner(ownerId, eq(contacts.id, contactId)))[0];
    },

    create(ownerId: string, { fields, createdBy }: NewContact): ContactRecord {
      const now = new Date();
      const row = database
        .insert(contacts)
        .values({
          ...fields,
          ownerId,
          createdByAccountId: createdBy.accountId,
          createdByAppId: createdBy.appId,
          createdAt: now,
          updatedAt: now,
        })
        .returning()
        .get();
      return toRecord(row);
    },

    /** The contacts of one import, all made or none. */
    createImported(
      ownerId: string,
      createdBy: ContactProvenance,
      importId: string,
      fields: readonly ContactFields[],
    ): ContactRecord[] {
      const now = new Date();
      return database.transaction((transaction) =>
        fields.map((contact) =>
          toRecord(
            transaction
              .insert(contacts)
              .values({
                ...contact,
                ownerId,
                importId,
                createdByAccountId: createdBy.accountId,
                createdByAppId: createdBy.appId,
                createdAt: now,
                updatedAt: now,
              })
              .returning()
              .get(),
          ),
        ),
      );
    },

    /** What the owner's import `importId` made, and still holds. */
    listByImport(ownerId: string, importId: string): ContactRecord[] {
      return select(ofOwner(ownerId, eq(contacts.importId, importId)));
    },

    deleteByImport(ownerId: string, importId: string): ContactRecord[] {
      return remove(ofOwner(ownerId, eq(contacts.importId, importId)));
    },

    /** Forgets which import made the contacts created before `before`. */
    forgetImports(before: Date): void {
      database
        .update(contacts)
        .set({ importId: null })
        .where(and(isNotNull(contacts.importId), lt(contacts.createdAt, before)))
        .run();
    },

    /** A field left out of `fields` stays as stored. */
    update: (ownerId: string, contactId: string, fields: ContactFieldsPatch) =>
      change(ownerId, contactId, { ...fields, updatedAt: new Date() }),

    updateAvatar: (
      ownerId: string,
      contactId: string,
      avatar: AvatarReference,
      photoBytes: number,
    ) => change(ownerId, contactId, { avatar, photoBytes, updatedAt: new Date() }),

    /** Into the trash (`at`), or out of it (`null`). */
    setDeletedAt: (ownerId: string, contactId: string, at: Date | null) =>
      change(ownerId, contactId, { deletedAt: at, updatedAt: new Date() }),

    /** Returns the deleted contact, or `undefined` when the owner had no such contact. */
    delete(ownerId: string, contactId: string): ContactRecord | undefined {
      return remove(ofOwner(ownerId, eq(contacts.id, contactId)))[0];
    },

    /** Returns what was deleted, to drop the photos with them. */
    deleteByOwner(ownerId: string): ContactRecord[] {
      return remove(eq(contacts.ownerId, ownerId));
    },

    /** Deletes what was trashed before `before`, of one owner or of everyone. */
    deleteTrashed(before: Date, ownerId?: string): ContactRecord[] {
      return remove(
        and(
          isNotNull(contacts.deletedAt),
          lt(contacts.deletedAt, before),
          ownerId === undefined ? undefined : eq(contacts.ownerId, ownerId),
        ),
      );
    },

    /** What the owner's contacts weigh, rows and photos, the trashed ones told apart. */
    sizesByOwner(ownerId: string): { bytes: number; trashed: boolean }[] {
      return database
        .select()
        .from(contacts)
        .where(eq(contacts.ownerId, ownerId))
        .all()
        .map((row) => ({
          bytes: Buffer.byteLength(JSON.stringify(row)) + row.photoBytes,
          trashed: row.deletedAt !== null,
        }));
    },

    /** The ids of the contacts that are favourites of `accountId`, whoever owns them. */
    favoritesOf(accountId: string): Set<string> {
      const rows = database
        .select({ contactId: contactFavorites.contactId })
        .from(contactFavorites)
        .where(eq(contactFavorites.accountId, accountId))
        .all();
      return new Set(rows.map((row) => row.contactId));
    },

    setFavorite(contactId: string, accountId: string, favorite: boolean): void {
      if (favorite) {
        database
          .insert(contactFavorites)
          .values({ contactId, accountId })
          .onConflictDoNothing()
          .run();
        return;
      }
      database
        .delete(contactFavorites)
        .where(
          and(eq(contactFavorites.contactId, contactId), eq(contactFavorites.accountId, accountId)),
        )
        .run();
    },

    /** Every favourite of the account, on anyone's contacts. */
    deleteFavoritesOf(accountId: string): void {
      database.delete(contactFavorites).where(eq(contactFavorites.accountId, accountId)).run();
    },
  };
}

export type ContactRepository = ReturnType<typeof createContactRepository>;
