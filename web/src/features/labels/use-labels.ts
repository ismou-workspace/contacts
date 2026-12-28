import { useUndoable } from '@ismou-workspace/app-react';
import {
  CONTACTS_TOPICS,
  type Label,
  type LabelInput,
  type LabelList,
  type LabelMember,
} from '@ismou-workspace/contacts-contracts/api';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import {
  createLabel,
  deleteLabel,
  fetchLabels,
  setMemberLabels,
  updateLabel,
} from '../../api/labels.api';
import { useMessages } from '../../translations';
import { type ContactEntity, isContact, memberOf } from '../contacts/contact-entity';
import { holds } from '../contacts/contact-groups';
import { useFailure } from '../contacts/use-contact-operations';

/** Every query of labels lies under it: the server reports the topic when they change. */
export const LABELS_QUERY_KEY = [CONTACTS_TOPICS.labels] as const;

const NO_LABELS: Label[] = [];

/** The account's labels, by name. */
export function useLabels() {
  const query = useQuery({
    queryKey: LABELS_QUERY_KEY,
    queryFn: ({ signal }) => fetchLabels(signal),
  });
  return { labels: query.data?.labels ?? NO_LABELS, isPending: query.isPending };
}

const same = (a: LabelMember, b: LabelMember) =>
  a.providerId === b.providerId && a.ownerId === b.ownerId && a.contactId === b.contactId;

/** Labelling and the labels themselves, each with its way back. */
export function useLabelActions() {
  const queryClient = useQueryClient();
  const { done } = useUndoable();
  const fail = useFailure();
  const t = useMessages();

  const current = useCallback(
    () => queryClient.getQueryData<LabelList>(LABELS_QUERY_KEY)?.labels ?? [],
    [queryClient],
  );
  const refresh = useCallback(
    () => queryClient.invalidateQueries({ queryKey: LABELS_QUERY_KEY }),
    [queryClient],
  );

  return useMemo(() => {
    /** Sets one contact's labels; the answer is the account's labels as they are now. */
    const set = async (member: LabelMember, labelIds: string[]) => {
      const list = await setMemberLabels({ member, labelIds });
      queryClient.setQueryData<LabelList>(LABELS_QUERY_KEY, list);
    };
    const idsOf = (member: LabelMember) =>
      current()
        .filter((label) => label.members.some((other) => same(other, member)))
        .map((label) => label.id);

    /** Adds the label to the contacts, or takes it off them. */
    async function apply(label: Label, contacts: readonly ContactEntity[], on: boolean) {
      const changed = contacts.filter((contact) => holds(label, contact) !== on).map(memberOf);
      if (changed.length === 0) return;
      const before = changed.map((member) => ({ member, ids: idsOf(member) }));
      try {
        for (const { member, ids } of before) {
          await set(member, on ? [...ids, label.id] : ids.filter((id) => id !== label.id));
        }
        done({
          message: on ? t.toasts.addedTo(label.name) : t.toasts.removedFrom(label.name),
          undo: async () => {
            for (const { member, ids } of before) await set(member, ids);
          },
        });
      } catch (error) {
        fail(error);
        await refresh();
      }
    }

    /** Creates a label, with these contacts in it. Throws: the dialog shows why. */
    async function create(input: LabelInput, contacts: readonly ContactEntity[] = []) {
      const label = await createLabel(input);
      await refresh();
      for (const contact of contacts) {
        const member = memberOf(contact);
        await set(member, [...idsOf(member), label.id]);
      }
      done({
        message: t.toasts.labelCreated(label.name),
        undo: async () => {
          await deleteLabel(label.id);
          await refresh();
        },
      });
      return label;
    }

    async function change(label: Label, input: LabelInput) {
      await updateLabel(label.id, input);
      await refresh();
      done({
        message: t.toasts.saved,
        undo: async () => {
          await updateLabel(label.id, { name: label.name, color: label.color });
          await refresh();
        },
      });
    }

    async function remove(label: Label) {
      try {
        await deleteLabel(label.id);
        await refresh();
      } catch (error) {
        fail(error);
        return;
      }
      done({
        message: t.toasts.labelDeleted(label.name),
        undo: async () => {
          const again = await createLabel({ name: label.name, color: label.color });
          await refresh();
          for (const member of label.members) await set(member, [...idsOf(member), again.id]);
        },
      });
    }

    return { apply, create, change, remove };
  }, [queryClient, current, refresh, done, fail, t]);
}

/** Whether all, some or none of the contacts carry the label. */
export function carried(label: Label, contacts: readonly ContactEntity[]) {
  const count = contacts.filter((contact) =>
    label.members.some((member) => isContact(contact, member)),
  ).length;
  return count === 0 ? 'none' : count === contacts.length ? 'all' : 'some';
}
