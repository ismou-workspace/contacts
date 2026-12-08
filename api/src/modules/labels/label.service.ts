import type { CoreChangesClient } from '@ismou-workspace/app-server';
import {
  CONTACTS_TOPICS,
  type Label,
  type LabelFields,
  type LabelMember,
} from '@ismou-workspace/contacts-contracts/api';
import { HTTPException } from 'hono/http-exception';
import type { LabelRepository } from './label.repository';

const notFound = () => new HTTPException(404, { message: 'Label not found.' });

export interface LabelServiceOptions {
  labels: LabelRepository;
  /** Tells the account's pages its labels changed (fire and forget). */
  changes: Pick<CoreChangesClient, 'topic'>;
}

/**
 * Each account's labels, on contacts of any provider. They hold references only: whether the
 * account still reaches a contact is the core's business when the web client lists them.
 */
export function createLabelService({ labels, changes }: LabelServiceOptions) {
  const changed = (accountId: string) => void changes.topic(accountId, CONTACTS_TOPICS.labels);

  function getLabel(accountId: string, labelId: string): Label {
    const label = labels.find(accountId, labelId);
    if (!label) throw notFound();
    return label;
  }

  return {
    list(accountId: string): Label[] {
      return labels.listByAccount(accountId);
    },

    create(accountId: string, fields: LabelFields): Label {
      const label = labels.create(accountId, fields);
      changed(accountId);
      return label;
    },

    update(accountId: string, labelId: string, fields: LabelFields): Label {
      if (!labels.update(accountId, labelId, fields)) throw notFound();
      changed(accountId);
      return getLabel(accountId, labelId);
    },

    delete(accountId: string, labelId: string): void {
      if (!labels.delete(accountId, labelId)) throw notFound();
      changed(accountId);
    },

    /** The labels one contact carries, all of them: every id must be one of the account's labels. */
    setMemberLabels(accountId: string, member: LabelMember, labelIds: readonly string[]): Label[] {
      const unique = [...new Set(labelIds)];
      for (const labelId of unique) getLabel(accountId, labelId);
      labels.replaceMemberLabels(accountId, member, unique);
      changed(accountId);
      return labels.listByAccount(accountId);
    },

    /** A contact moved to another provider keeps its labels; a deleted one (`to: null`) leaves them. */
    moveMember(accountId: string, from: LabelMember, to: LabelMember | null): void {
      labels.replaceMember(accountId, from, to);
      changed(accountId);
    },

    /**
     * A deleted account: its labels go, and so do the references, in anyone's labels, to the
     * contacts it owned (no provider answers for them any more): their accounts hear of it.
     */
    deleteForAccount(accountId: string): void {
      labels.deleteByAccount(accountId);
      for (const holder of labels.deleteMembersOwnedBy(accountId)) changed(holder);
    },
  };
}

export type LabelService = ReturnType<typeof createLabelService>;
