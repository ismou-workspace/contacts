import {
  createEntity,
  type EntitySource,
  entityKey,
  isHomeSource,
  moveAcrossSources,
  useAppSession,
  useGivenShares,
  useUndoable,
} from '@ismou-workspace/app-react';
import {
  CONTACT_OPERATIONS,
  CONTACT_TYPE_ID,
  ContactSchema,
  contactInputOf,
} from '@ismou-workspace/contacts-contracts';
import { Button, Dialog } from '@ismou-workspace/ui';
import { type ReactNode, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { moveLabelMember } from '../../api/labels.api';
import { personPath } from '../../app.paths';
import { useMessages } from '../../translations';
import { type ContactEntity, memberOf } from '../contacts/contact-entity';
import { useContactOperations, useFailure } from '../contacts/use-contact-operations';
import { providerOf, useContacts } from '../contacts/use-contacts';

interface Asked {
  contacts: readonly ContactEntity[];
  to: EntitySource;
}

/**
 * Moving contacts to another source: asks first when a photo would be lost, then copies, removes,
 * and carries labels and the favourite over.
 */
export function useMove(): {
  move: (contacts: readonly ContactEntity[], to: EntitySource) => void;
  dialog: ReactNode;
} {
  const t = useMessages();
  const { appId } = useAppSession();
  const { providers } = useContacts();
  const operations = useContactOperations();
  const shares = useGivenShares(CONTACT_TYPE_ID);
  const { done } = useUndoable();
  const fail = useFailure();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [asked, setAsked] = useState<Asked>();

  const nameOf = (to: EntitySource) => (isHomeSource(to, appId) ? t.form.home : to.name);
  const takesPhotos = (to: EntitySource) =>
    providers.find(({ id }) => id === to.providerId)?.operations.includes(CONTACT_OPERATIONS.photo);
  const losingPhoto = (contacts: readonly ContactEntity[], to: EntitySource) =>
    takesPhotos(to) ? [] : contacts.filter(({ data }) => data.avatar.kind === 'file');

  async function moveOne(contact: ContactEntity, to: EntitySource) {
    const restoreBox: { restore: (() => Promise<unknown>) | null } = { restore: null };
    const result = await moveAcrossSources({
      entity: contact,
      to: { source: to },
      create: async (original) => {
        const { entity } = await createEntity(
          {
            type: CONTACT_TYPE_ID,
            providerId: to.providerId,
            ...(to.placeId && { placeId: to.placeId }),
            body: contactInputOf(original.data),
          },
          ContactSchema,
        );
        const { avatar } = original.data;
        if (avatar.kind === 'file' && takesPhotos(to)) {
          const response = await fetch(avatar.url);
          await operations.setPhoto(entity, await response.blob());
        }
        return entity;
      },
      matches: (copy, original) =>
        copy.data.fullName === original.data.fullName &&
        copy.data.emails.length === original.data.emails.length &&
        copy.data.phones.length === original.data.phones.length,
      remove: async (entity) => {
        restoreBox.restore = await operations.removeOne(entity, providerOf(providers, entity));
        return restoreBox.restore;
      },
    });
    return result;
  }

  async function run({ contacts, to }: Asked) {
    const lost = losingPhoto(contacts, to).length;
    const undos: (() => Promise<unknown>)[] = [];
    let moved = 0;
    let last: ContactEntity | undefined;
    for (const contact of contacts) {
      try {
        const result = await moveOne(contact, to);
        if (result.status === 'failed') {
          fail(result.error, t.toasts.moveFailed);
          continue;
        }
        const copy = result.copy;
        if (result.status === 'copied') {
          fail(result.error, t.toasts.copiedNotRemoved);
          continue;
        }
        moved += 1;
        last = copy;
        const starred = contact.data.favorite;
        await moveLabelMember({ from: memberOf(contact), to: memberOf(copy) });
        if (starred)
          await operations.star([{ ...copy, data: { ...copy.data, favorite: false } }], true);
        const { undo } = result;
        if (undo) {
          undos.push(async () => {
            await moveLabelMember({ from: memberOf(copy), to: memberOf(contact) });
            await undo();
          });
        }
      } catch (error) {
        fail(error, t.toasts.moveFailed);
      }
    }
    await operations.refresh();
    if (moved === 0) return;
    if (contacts.length === 1 && last && pathname.includes(contacts[0]?.id ?? '')) {
      navigate(personPath(last), { replace: true });
    }
    done({
      message: lost > 0 ? t.toasts.movedWithoutPhoto(nameOf(to), lost) : t.toasts.moved(nameOf(to)),
      ...(undos.length > 0 && {
        undo: async () => {
          for (const undo of undos) await undo();
          await operations.refresh();
        },
      }),
    });
  }

  const move = (contacts: readonly ContactEntity[], to: EntitySource) => {
    if (losingPhoto(contacts, to).length > 0) setAsked({ contacts, to });
    else void run({ contacts, to });
  };

  const dialog = asked && (
    <Dialog
      open
      onClose={() => setAsked(undefined)}
      title={t.move.title}
      actions={
        <>
          <Button onClick={() => setAsked(undefined)}>{t.common.cancel}</Button>
          <Button
            variant="ink"
            onClick={() => {
              const chosen = asked;
              setAsked(undefined);
              void run(chosen);
            }}
          >
            {t.move.move}
          </Button>
        </>
      }
    >
      <p>{t.move.text(asked.to.name)}</p>
      {asked.contacts.some((contact) => shares.has(entityKey(contact))) && <p>{t.move.shared}</p>}
    </Dialog>
  );

  return { move, dialog };
}
