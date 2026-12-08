import {
  type CoreActivityClient,
  type CoreStorageClient,
  createPlatform,
  type PlatformConfig,
} from '@ismou-workspace/app-server';
import { createApiApp, type Logger } from '@ismou-workspace/server-kit';
import { appFaviconSvg } from '@ismou-workspace/ui/brand';
import type { ContactsConfig } from './contacts.config';
import { contactsManifest } from './contacts.manifest';
import type { ContactsDatabase } from './database/contacts-database';
import { createContactProviders } from './modules/contacts/contact.providers';
import { createContactRepository } from './modules/contacts/contact.repository';
import { createContactService } from './modules/contacts/contact.service';
import { createLabelRepository } from './modules/labels/label.repository';
import { createLabelRoutes } from './modules/labels/label.routes';
import { createLabelService } from './modules/labels/label.service';

export interface ContactsAppOptions {
  database: ContactsDatabase;
  config: ContactsConfig;
  /** Logs every request and platform failures. Without one (tests), nothing is logged. */
  logger?: Logger;
  /** Replaces the activity reporting to the core (tests). Defaults to the platform's. */
  activity?: CoreActivityClient;
  /** Replaces the core storage (tests). Defaults to the platform's. */
  storage?: CoreStorageClient;
  /** Outbound HTTP to the core (tests). Defaults to the global `fetch`. */
  fetch?: typeof globalThis.fetch;
}

/** What `@ismou-workspace/app-server` needs to know about the contacts app. */
export function contactsPlatformConfig(
  config: ContactsConfig,
  fetch?: typeof globalThis.fetch,
): PlatformConfig {
  return {
    appUrl: config.publicUrl,
    coreUrl: config.coreUrl,
    coreInternalUrl: config.coreInternalUrl,
    manifest: contactsManifest,
    icon: appFaviconSvg('contacts'),
    fetch,
  };
}

/**
 * Composition root of the contact API: its contacts, served to the core as a provider only
 * (its own web client reaches them through the relay, like every other provider's), and the
 * labels of its web client.
 */
export function createContactsApp({
  database,
  config,
  logger,
  activity,
  storage,
  fetch,
}: ContactsAppOptions) {
  // The platform takes the providers, while the contacts and labels take the platform's
  // storage, activity and changes: the providers reach the service once requests come in.
  const platform = createPlatform({
    database,
    config: contactsPlatformConfig(config, fetch),
    logger,
    providers: createContactProviders({
      appId: contactsManifest.id,
      appUrl: config.publicUrl,
      contactService: () => contactService,
    }),
    onAccountDeleted: async (accountId) => {
      await contactService.deleteOwnedBy(accountId);
      labelService.deleteForAccount(accountId);
    },
  });
  const labelService = createLabelService({
    labels: createLabelRepository(database),
    changes: platform.changes,
  });
  const contactStorage = storage ?? platform.storage;
  const contactService = createContactService({
    contacts: createContactRepository(database, contactStorage.publicUrl),
    storage: contactStorage,
    activity: activity ?? platform.activity,
  });

  return createApiApp({
    publicUrl: config.publicUrl,
    routes: [
      platform.routes,
      createLabelRoutes({ labelService, requirePermissions: platform.requirePermissions }),
    ],
    webClient: config.webRoot
      ? { root: config.webRoot, serverPrefixes: ['/api/', '/.well-known/'] }
      : undefined,
    logger,
  });
}
