import {
  callEntityOperation,
  createEntity,
  deleteEntity,
  deleteEntityShare,
  entityKey,
  entityQueryKeys,
  entityTarget,
  invalidateEntities,
  updateEntity,
  useAppSession,
  useUndoable,
} from '@ismou-workspace/app-react';
import {
  CONTACT_OPERATIONS,
  CONTACT_TYPE_ID,
  type Contact,
  type ContactPatch,
  ContactSchema,
  contactInputOf,
} from '@ismou-workspace/contacts-contracts';
import { CONTACTS_TOPICS, type Label } from '@ismou-workspace/contacts-contracts/api';
import type { EntityList, ProviderSummary } from '@ismou-workspace/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { moveLabelMember, setMemberLabels } from '../../api/labels.api';
import { useMessages } from '../../translations';
import { contactDisplayName } from './contact-display-name';
import { type ContactEntity, memberOf } from './contact-entity';
import { labelsOf } from './contact-groups';
import { useContactAbilities } from './use-contact-abilities';
import { providerOf, useContacts } from './use-contacts';

/** What a face is drawn from, anew. */
export const newSeed = () => crypto.randomUUID();

/** Says a write failed: offline, or why. */
export function useFailure() {
  const t = useMessages();
  const { done } = useUndoable();
  return useCallback(
    (error: unknown, title?: string) => {
      const reason = error instanceof Error ? error.message : '';
      done({
        message: navigator.onLine
          ? [title, reason].filter(Boolean).join('. ') || String(error)
          : t.states.offline,
      });
    },
    [done, t],
  );
}

/** Every write of contacts: done at once, offering the real way back. */
export function useContactOperations() {
  const queryClient = useQueryClient();
  const session = useAppSession();
  const { providers } = useContacts();
  const abilitiesOf = useContactAbilities();
  const { done } = useUndoable();
  const fail = useFailure();
  const t = useMessages();

  return useMemo(() => {
    const refresh = () => invalidateEntities(queryClient, CONTACT_TYPE_ID);
    /** Changes the lists on screen before the refetch lands. */
    const patchLists = (change: (contacts: ContactEntity[]) => ContactEntity[]) =>
      queryClient.setQueriesData<EntityList<Contact>>(
        { queryKey: entityQueryKeys.lists(CONTACT_TYPE_ID) },
        (list) => list && { ...list, entities: change(list.entities) },
      );
    const replace = (updated: ContactEntity) =>
      patchLists((contacts) =>
        contacts.map((one) => (entityKey(one) === entityKey(updated) ? updated : one)),
      );
    const labels = () =>
      queryClient.getQueryData<{ labels: Label[] }>([CONTACTS_TOPICS.labels])?.labels ?? [];
    const refreshLabels = () =>
      queryClient.invalidateQueries({ queryKey: [CONTACTS_TOPICS.labels] });

    async function star(contacts: readonly ContactEntity[], favorite: boolean) {
      const changed = contacts.filter(
        (contact) =>
          contact.data.favorite !== favorite &&
          abilitiesOf(contact, providerOf(providers, contact)).star,
      );
      const set = async (value: boolean) => {
        const keys = new Set(changed.map(entityKey));
        patchLists((all) =>
          all.map((one) =>
            keys.has(entityKey(one)) ? { ...one, data: { ...one.data, favorite: value } } : one,
          ),
        );
        for (const contact of changed) {
          await callEntityOperation(entityTarget(contact), CONTACT_OPERATIONS.star, {
            body: { favorite: value },
          });
        }
        await refresh();
      };
      if (changed.length === 0) return;
      try {
        await set(favorite);
        done({
          message: favorite ? t.toasts.favouriteAdded : t.toasts.favouriteRemoved,
          undo: () => set(!favorite),
        });
      } catch (error) {
        await refresh();
        fail(error);
      }
    }

    /** Deletes one and answers how to bring it back, or `null` when it can't be. */
    async function removeOne(
      contact: ContactEntity,
      provider: ProviderSummary | undefined,
    ): Promise<(() => Promise<unknown>) | null> {
      const { remove } = abilitiesOf(contact, provider);
      const target = entityTarget(contact);
      if (remove === 'leave') {
        await deleteEntityShare(target, session.account.id);
        return null;
      }
      if (remove === 'trash') {
        await callEntityOperation(target, CONTACT_OPERATIONS.trash);
        return () => callEntityOperation(target, CONTACT_OPERATIONS.restore);
      }
      // No trash there: it is written again from what was read, without its photo.
      const carried = labelsOf(labels(), contact).map((label) => label.id);
      await deleteEntity(target);
      await moveLabelMember({ from: memberOf(contact), to: null }).catch(() => undefined);
      return async () => {
        const { entity } = await createEntity(
          {
            type: CONTACT_TYPE_ID,
            providerId: contact.providerId,
            body: contactInputOf(contact.data),
          },
          ContactSchema,
        );
        if (carried.length > 0) {
          await setMemberLabels({ member: memberOf(entity), labelIds: carried });
          await refreshLabels();
        }
      };
    }

    /**
     * Deletes those that may be; the others are said to be read-only. A shared contact is left
     * only when it is the one asked about, after its question (`dialogs.leave`).
     */
    async function remove(contacts: readonly ContactEntity[]) {
      const allowed = contacts.filter((contact) => {
        const { remove } = abilitiesOf(contact, providerOf(providers, contact));
        return remove !== null && (remove !== 'leave' || contacts.length === 1);
      });
      const keys = new Set(allowed.map(entityKey));
      patchLists((all) => all.filter((one) => !keys.has(entityKey(one))));
      const restores: (() => Promise<unknown>)[] = [];
      let gone = 0;
      try {
        for (const contact of allowed) {
          const restore = await removeOne(contact, providerOf(providers, contact));
          gone += 1;
          if (restore) restores.push(restore);
        }
      } catch (error) {
        fail(error, t.remove.failed);
      }
      await refresh();
      if (gone === 0) {
        if (allowed.length === 0) done({ message: t.toasts.deletedPartly(0, contacts.length) });
        return;
      }
      const [first] = allowed;
      const provider = first && providerOf(providers, first);
      const name = first ? contactDisplayName(first.data) : '';
      const kept = contacts.length - allowed.length;
      const message =
        kept > 0
          ? t.toasts.deletedPartly(gone, kept)
          : contacts.length > 1 || !first
            ? t.toasts.deletedMany(gone)
            : abilitiesOf(first, provider).received
              ? t.toasts.removedMine(name)
              : provider?.external
                ? t.toasts.deletedFrom(name, provider.name)
                : t.toasts.deleted(name);
      done({
        message,
        ...(restores.length > 0 && {
          undo: async () => {
            for (const restore of restores) await restore();
            await refresh();
          },
        }),
      });
    }

    /** Sends what changed only; throws so the field keeps its text. */
    async function patch(contact: ContactEntity, change: ContactPatch) {
      const { entity } = await updateEntity(entityTarget(contact), { body: change }, ContactSchema);
      replace(entity);
      await refresh();
      return entity;
    }

    async function create(providerId: string, body: ReturnType<typeof contactInputOf>) {
      const { entity } = await createEntity(
        { type: CONTACT_TYPE_ID, providerId, body },
        ContactSchema,
      );
      await refresh();
      return entity;
    }

    async function setPhoto(contact: ContactEntity, file: Blob) {
      const form = new FormData();
      form.set('file', file, 'photo');
      await callEntityOperation(entityTarget(contact), CONTACT_OPERATIONS.photo, {
        method: 'PUT',
        body: form,
      });
      await refresh();
    }

    async function setFace(contact: ContactEntity, seed: string) {
      await callEntityOperation(entityTarget(contact), CONTACT_OPERATIONS.avatar, {
        body: { seed },
      });
      await refresh();
    }

    return { star, remove, removeOne, patch, create, setPhoto, setFace, refresh };
  }, [queryClient, session.account.id, providers, abilitiesOf, done, fail, t]);
}

export type ContactOperations = ReturnType<typeof useContactOperations>;
