import { sourcesOf, useEntities, useEntityTypes } from '@ismou-workspace/app-react';
import { CONTACT_TYPE_ID, ContactSchema } from '@ismou-workspace/contacts-contracts';
import { isOwnProvider, type ProviderSummary } from '@ismou-workspace/contracts';
import { type ContactEntity, type ContactRef, isContact } from './contact-entity';

const NO_CONTACTS: ContactEntity[] = [];
const NO_PROVIDERS: ProviderSummary[] = [];

/** Every contact of every provider the account reaches: lists filter it in the page. */
export function useContacts() {
  const query = useEntities(CONTACT_TYPE_ID, ContactSchema);
  const providers = query.data?.providers ?? NO_PROVIDERS;
  const contacts = query.data?.entities ?? NO_CONTACTS;
  return {
    contacts,
    providers,
    /** The account's own sources, those that can be asked and written. */
    sources: sourcesOf(providers),
    /** Sources that didn't answer: their contacts are missing. */
    silent: providers.filter(
      (provider) => !provider.available && (isOwnProvider(provider) || provider.consented),
    ),
    isPending: query.isPending,
    /** Nothing at all could be loaded. */
    failed: query.isError && !query.data,
    refetch: () => void query.refetch(),
  };
}

export type ContactsData = ReturnType<typeof useContacts>;

export function providerOf(
  providers: readonly ProviderSummary[],
  contact: Pick<ContactEntity, 'providerId'>,
): ProviderSummary | undefined {
  return providers.find((provider) => provider.id === contact.providerId);
}

export function useContact(ref: ContactRef) {
  const data = useContacts();
  const contact = data.contacts.find((entity) => isContact(entity, ref));
  return { ...data, contact, provider: contact && providerOf(data.providers, contact) };
}

export function useContactDefinition() {
  return useEntityTypes()?.get(CONTACT_TYPE_ID);
}
