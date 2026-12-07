import {
  callEntityOperation,
  createEntity,
  deleteEntity,
  type EntityListOptions,
  entityKey,
  entityQueryKeys,
  entityTarget,
  invalidateEntities,
  listEntities,
  updateEntity,
  useEntities,
} from '@ismou-workspace/app-react';
import {
  CONTACT_OPERATIONS,
  CONTACT_TYPE_ID,
  type Contact,
  type ContactInput,
  ContactSchema,
  contactInputOf,
} from '@ismou-workspace/contacts-contracts';
import { type EntityList, isOwnProvider, type ProviderSummary } from '@ismou-workspace/contracts';
import {
  keepPreviousData,
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { moveLabelMember } from '../../api/labels.api';
import { LABELS_QUERY_KEY } from '../labels/use-labels';
import { type ContactEntity, type ContactRef, isContact, memberOf } from './contact-entity';

const listOptions = (search: string): EntityListOptions => (search ? { params: { search } } : {});

/**
 * The contacts of every provider matching `search` (every contact when empty). Its key is the
 * one `useEntities` uses; the current rows stay on screen while the next search loads.
 */
export function useContacts(search: string) {
  const options = listOptions(search);
  return useQuery({
    queryKey: entityQueryKeys.list(CONTACT_TYPE_ID, options),
    queryFn: ({ signal }) => listEntities(CONTACT_TYPE_ID, ContactSchema, options, signal),
    placeholderData: keepPreviousData,
  });
}

/** Every contact of every provider: the sidebar's counts and the open contact come from it. */
export function useAllContacts() {
  return useEntities(CONTACT_TYPE_ID, ContactSchema, listOptions(''));
}

/**
 * Whether a list mixes several providers, so each row names its own: the reachable providers
 * storing the account's contacts (a bridge turned off or not linked stores none) or holding
 * some of the list's.
 */
export function mixesProviders(
  providers: readonly ProviderSummary[] | undefined,
  contacts: readonly Pick<ContactEntity, 'providerId'>[],
): boolean {
  const mixed = (providers ?? []).filter(
    (provider) =>
      provider.available &&
      (isOwnProvider(provider) || contacts.some((contact) => contact.providerId === provider.id)),
  );
  return mixed.length > 1;
}

/** The provider of each contact, by id. */
export function providerOf(
  providers: readonly ProviderSummary[] | undefined,
  contact: Pick<ContactEntity, 'providerId'>,
): ProviderSummary | undefined {
  return providers?.find((provider) => provider.id === contact.providerId);
}

/**
 * One contact of any provider, found among every contact the account reaches (which says
 * through which share it is reached). `contact` is `undefined` while loading or once it is gone.
 */
export function useContact(ref: ContactRef) {
  const contacts = useAllContacts();
  const contact = contacts.data?.entities.find((entity) => isContact(entity, ref));
  return {
    contact,
    provider: contact && providerOf(contacts.data?.providers, contact),
    isPending: contacts.isPending,
    error: contacts.error,
  };
}

type CachedContacts = EntityList<Contact>;

/** Applies a change to every cached list, so the screen is right before the refetch lands. */
function updateCachedLists(
  queryClient: QueryClient,
  update: (entities: ContactEntity[]) => ContactEntity[],
) {
  queryClient.setQueriesData<CachedContacts>(
    { queryKey: entityQueryKeys.lists(CONTACT_TYPE_ID) },
    (list) => list && { ...list, entities: update(list.entities) },
  );
  return invalidateEntities(queryClient, CONTACT_TYPE_ID);
}

function replaceCachedContact(queryClient: QueryClient, updated: ContactEntity) {
  return updateCachedLists(queryClient, (entities) =>
    entities.map((entity) => (entityKey(entity) === entityKey(updated) ? updated : entity)),
  );
}

export interface ContactCreation {
  /** One of the providers taking new contacts (`isOwnProvider`, implementing `create`). */
  providerId: string;
  input: ContactInput;
}

export function useCreateContact() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ providerId, input }: ContactCreation) =>
      createEntity({ type: CONTACT_TYPE_ID, providerId, body: input }, ContactSchema),
    onSuccess: () => invalidateEntities(queryClient, CONTACT_TYPE_ID),
  });
}

interface ContactUpdate {
  contact: ContactEntity;
  /** The whole contact: an update replaces every field. */
  input: ContactInput;
}

export function useUpdateContact() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ contact, input }: ContactUpdate) =>
      updateEntity(entityTarget(contact), { body: input }, ContactSchema),
    onSuccess: ({ entity }) => replaceCachedContact(queryClient, entity),
  });
}

export function useUploadContactPhoto() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ contact, photo }: { contact: ContactEntity; photo: File }) => {
      const form = new FormData();
      form.set('file', photo);
      return callEntityOperation(entityTarget(contact), CONTACT_OPERATIONS.photo, {
        method: 'PUT',
        body: form,
      });
    },
    onSuccess: () => invalidateEntities(queryClient, CONTACT_TYPE_ID),
  });
}

export function useRegenerateContactAvatar() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ contact, seed }: { contact: ContactEntity; seed: string }) =>
      callEntityOperation(entityTarget(contact), CONTACT_OPERATIONS.avatar, { body: { seed } }),
    onSuccess: () => invalidateEntities(queryClient, CONTACT_TYPE_ID),
  });
}

/**
 * Its labels let go of it. A label failing to do so only keeps a reference no provider answers
 * for, which is never shown: the deletion stands.
 */
async function forgetLabels(contact: ContactEntity) {
  await moveLabelMember({ from: memberOf(contact), to: null }).catch(() => undefined);
}

export function useDeleteContact() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (contact: ContactEntity) => {
      await deleteEntity(entityTarget(contact));
      await forgetLabels(contact);
    },
    onSuccess: (_result, deleted) =>
      Promise.all([
        updateCachedLists(queryClient, (entities) =>
          entities.filter((entity) => entityKey(entity) !== entityKey(deleted)),
        ),
        queryClient.invalidateQueries({ queryKey: LABELS_QUERY_KEY }),
      ]),
  });
}

export interface ContactMove {
  contact: ContactEntity;
  /** Where it goes: a provider taking new contacts. */
  to: ProviderSummary;
}

/**
 * Moves a contact to another provider: created there from its fields, then deleted here, and
 * its labels follow. Not atomic: a deletion that fails leaves it in both places. A generated
 * face follows where the target draws faces too; a photo stays behind.
 */
export function useMoveContact() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ contact, to }: ContactMove): Promise<ContactEntity> => {
      const { entity: moved } = await createEntity(
        { type: CONTACT_TYPE_ID, providerId: to.id, body: contactInputOf(contact.data) },
        ContactSchema,
      );
      const { avatar } = contact.data;
      if (avatar.kind === 'generated' && to.operations.includes(CONTACT_OPERATIONS.avatar)) {
        // Only the face is at stake: the moved contact is complete without it.
        await callEntityOperation(entityTarget(moved), CONTACT_OPERATIONS.avatar, {
          body: { seed: avatar.seed },
        }).catch(() => undefined);
      }
      await deleteEntity(entityTarget(contact));
      await moveLabelMember({ from: memberOf(contact), to: memberOf(moved) });
      return moved;
    },
    onSettled: () =>
      Promise.all([
        invalidateEntities(queryClient, CONTACT_TYPE_ID),
        queryClient.invalidateQueries({ queryKey: LABELS_QUERY_KEY }),
      ]),
  });
}
