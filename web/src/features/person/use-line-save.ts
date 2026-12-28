import { useUndoable } from '@ismou-workspace/app-react';
import type { ContactPatch } from '@ismou-workspace/contacts-contracts';
import { ApiError } from '@ismou-workspace/web-kit';
import { useCallback } from 'react';
import { useMessages } from '../../translations';
import type { ContactEntity } from '../contacts/contact-entity';
import { useContactOperations, useFailure } from '../contacts/use-contact-operations';

/**
 * Saves one change of a contact and offers to take it back. Thrown, what is said: a server that
 * didn't answer can be tried again, the text stays.
 */
export function useLineSave(contact: ContactEntity) {
  const t = useMessages();
  const { patch } = useContactOperations();
  const { done } = useUndoable();
  const fail = useFailure();

  return useCallback(
    async (change: ContactPatch, message: string) => {
      const before = Object.fromEntries(
        Object.keys(change).map((key) => [key, contact.data[key as keyof ContactPatch]]),
      ) as ContactPatch;
      let saved: ContactEntity;
      try {
        saved = await patch(contact, change);
      } catch (error) {
        if (!navigator.onLine) throw new Error(t.states.offline);
        if (error instanceof ApiError && error.status < 500) throw error;
        throw Object.assign(new Error(t.errors.save), { retry: true });
      }
      done({
        message,
        undo: async () => {
          await patch(saved, before).catch((error) => {
            fail(error);
            throw error;
          });
        },
      });
    },
    [contact, patch, done, fail, t],
  );
}
