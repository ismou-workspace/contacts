import { randomUUID } from 'node:crypto';
import type {
  ContactAddress,
  ContactDate,
  ContactEmail,
  ContactPhone,
  ContactRelation,
  ContactWebsite,
} from '@ismou-workspace/contacts-contracts';
import type { AvatarReference } from '@ismou-workspace/contracts';
import { sql } from 'drizzle-orm';
import { index, integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

/** A list of values, as JSON: empty by default. */
const list = <Item>() => text({ mode: 'json' }).$type<Item[]>().notNull().default(sql`'[]'`);

/** The contacts the contacts app provides (`contacts.contact`), each its owner's. */
export const contacts = sqliteTable(
  'contacts',
  {
    id: text()
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    /** Account id (OIDC `sub`) of the owner: the only account the provider answers for. */
    ownerId: text().notNull(),
    prefix: text(),
    firstName: text().notNull(),
    middleName: text(),
    lastName: text().notNull(),
    suffix: text(),
    nickname: text(),
    phoneticFirstName: text(),
    phoneticMiddleName: text(),
    phoneticLastName: text(),
    emails: list<ContactEmail>(),
    phones: list<ContactPhone>(),
    addresses: list<ContactAddress>(),
    company: text(),
    department: text(),
    jobTitle: text(),
    /** `YYYY-MM-DD`, if known. */
    birthday: text(),
    dates: list<ContactDate>(),
    websites: list<ContactWebsite>(),
    relations: list<ContactRelation>(),
    note: text(),
    /** A fresh random seed at creation (never the contact id), or an uploaded photo. */
    avatar: text()
      .$type<AvatarReference>()
      .notNull()
      .$defaultFn(() => `generated:${randomUUID()}`),
    /** The size of the uploaded photo, for the account's usage; 0 with a generated face. */
    photoBytes: integer().notNull().default(0),
    /** Account id of who created the contact (the owner, or someone it is shared with). */
    createdByAccountId: text().notNull(),
    /** Manifest id of the app the contact was created through. */
    createdByAppId: text().notNull(),
    createdAt: integer({ mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer({ mode: 'timestamp_ms' }).notNull(),
    /** In the trash since then: hidden until restored, deleted for good a day later. */
    deletedAt: integer({ mode: 'timestamp_ms' }),
    /** The import that made it, kept while it can be taken back. */
    importId: text(),
  },
  (table) => [
    index('contacts_owner_id_index').on(table.ownerId),
    index('contacts_deleted_at_index').on(table.deletedAt),
    index('contacts_import_id_index').on(table.importId),
  ],
);

/** The favourites of each account, on its own contacts and on those shared with it. */
export const contactFavorites = sqliteTable(
  'contact_favorites',
  {
    contactId: text()
      .notNull()
      .references(() => contacts.id, { onDelete: 'cascade' }),
    accountId: text().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.contactId, table.accountId] }),
    index('contact_favorites_account_id_index').on(table.accountId),
  ],
);
