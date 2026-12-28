import type { Label, LabelFields, LabelMember } from '@ismou-workspace/contacts-contracts/api';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import type { ContactsDatabase } from '../../database/contacts-database';
import { labelMembers, labels } from './label.entity';

/** Labels are read and changed for one account at a time: another account's are never reached. */
export function createLabelRepository(database: ContactsDatabase) {
  const isMember = ({ providerId, ownerId, contactId }: LabelMember) =>
    and(
      eq(labelMembers.providerId, providerId),
      eq(labelMembers.ownerId, ownerId),
      eq(labelMembers.contactId, contactId),
    );

  const labelIdsOf = (accountId: string) =>
    database.select({ id: labels.id }).from(labels).where(eq(labels.accountId, accountId));

  function withMembers(rows: (typeof labels.$inferSelect)[]): Label[] {
    const ids = rows.map((row) => row.id);
    const members = ids.length
      ? database.select().from(labelMembers).where(inArray(labelMembers.labelId, ids)).all()
      : [];
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      color: row.color,
      members: members
        .filter((member) => member.labelId === row.id)
        .map(({ providerId, ownerId, contactId }) => ({ providerId, ownerId, contactId })),
    }));
  }

  return {
    /** Alphabetically, whatever the case. */
    listByAccount(accountId: string): Label[] {
      return withMembers(
        database
          .select()
          .from(labels)
          .where(eq(labels.accountId, accountId))
          .orderBy(asc(sql`lower(${labels.name})`), asc(labels.createdAt))
          .all(),
      );
    },

    find(accountId: string, labelId: string): Label | undefined {
      const row = database
        .select()
        .from(labels)
        .where(and(eq(labels.accountId, accountId), eq(labels.id, labelId)))
        .get();
      return row && withMembers([row])[0];
    },

    create(accountId: string, fields: LabelFields): Label {
      const row = database
        .insert(labels)
        .values({ ...fields, accountId, createdAt: new Date() })
        .returning()
        .get();
      return { id: row.id, name: row.name, color: row.color, members: [] };
    },

    /** Whether the account had that label. */
    update(accountId: string, labelId: string, fields: LabelFields): boolean {
      return (
        database
          .update(labels)
          .set(fields)
          .where(and(eq(labels.accountId, accountId), eq(labels.id, labelId)))
          .run().changes > 0
      );
    },

    /** Whether the account had that label; its references go with it. */
    delete(accountId: string, labelId: string): boolean {
      return (
        database
          .delete(labels)
          .where(and(eq(labels.accountId, accountId), eq(labels.id, labelId)))
          .run().changes > 0
      );
    },

    /** The account's labels holding `member` become exactly `labelIds` (labels of the account). */
    replaceMemberLabels(accountId: string, member: LabelMember, labelIds: readonly string[]): void {
      database.transaction((transaction) => {
        transaction
          .delete(labelMembers)
          .where(and(isMember(member), inArray(labelMembers.labelId, labelIdsOf(accountId))))
          .run();
        if (labelIds.length === 0) return;
        transaction
          .insert(labelMembers)
          .values(labelIds.map((labelId) => ({ labelId, ...member })))
          .onConflictDoNothing()
          .run();
      });
    },

    /** In the account's labels, the references to `from` name `to` instead (or go, `null`). */
    replaceMember(accountId: string, from: LabelMember, to: LabelMember | null): void {
      database.transaction((transaction) => {
        const holding = transaction
          .select({ labelId: labelMembers.labelId })
          .from(labelMembers)
          .where(and(isMember(from), inArray(labelMembers.labelId, labelIdsOf(accountId))))
          .all();
        if (holding.length === 0) return;
        transaction
          .delete(labelMembers)
          .where(
            and(
              isMember(from),
              inArray(
                labelMembers.labelId,
                holding.map(({ labelId }) => labelId),
              ),
            ),
          )
          .run();
        if (!to) return;
        transaction
          .insert(labelMembers)
          .values(holding.map(({ labelId }) => ({ labelId, ...to })))
          .onConflictDoNothing()
          .run();
      });
    },

    /** The account's labels, with what they hold. */
    deleteByAccount(accountId: string): void {
      database.delete(labels).where(eq(labels.accountId, accountId)).run();
    },

    /**
     * Every reference, in anyone's labels, to contacts a provider's owner had: those named, or
     * all of them. Returns the accounts whose labels held some.
     */
    deleteMembersOf(providerId: string, ownerId: string, contactIds?: readonly string[]): string[] {
      const held = and(
        eq(labelMembers.providerId, providerId),
        eq(labelMembers.ownerId, ownerId),
        contactIds && inArray(labelMembers.contactId, [...contactIds]),
      );
      return database.transaction((transaction) => {
        const holders = transaction
          .selectDistinct({ accountId: labels.accountId })
          .from(labelMembers)
          .innerJoin(labels, eq(labels.id, labelMembers.labelId))
          .where(held)
          .all();
        transaction.delete(labelMembers).where(held).run();
        return holders.map(({ accountId }) => accountId);
      });
    },
  };
}

export type LabelRepository = ReturnType<typeof createLabelRepository>;
