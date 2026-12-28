import {
  type CoreActivityClient,
  type CoreStorageClient,
  createPlatform,
  type PlatformConfig,
} from '@ismou-workspace/app-server';
import { createApiApp, type Logger } from '@ismou-workspace/server-kit';
import { appIconSvg } from '@ismou-workspace/ui/brand';
import type { ContactsConfig } from './contacts.config';
import { contactsManifest } from './contacts.manifest';
import type { ContactsDatabase } from './database/contacts-database';
import { createContactProviders } from './modules/contacts/contact.providers';
import { createPurge, startPurging } from './modules/contacts/contact.purge';
import { createContactRepository } from './modules/contacts/contact.repository';
import { createContactService } from './modules/contacts/contact.service';
import { createContactsExport } from './modules/export/contacts-export.service';
import { createImportRoutes } from './modules/imports/import.routes';
import { createImportService } from './modules/imports/import.service';
import { createLabelRepository } from './modules/labels/label.repository';
import { createLabelRoutes } from './modules/labels/label.routes';
import { createLabelService } from './modules/labels/label.service';
import { createPhoneSyncRepository } from './modules/phones/phone-sync.repository';
import { createPhoneSyncRoutes } from './modules/phones/phone-sync.routes';
import { createPhoneSyncService } from './modules/phones/phone-sync.service';
import { createPreferencesRepository } from './modules/preferences/preferences.repository';
import { createPreferencesRoutes } from './modules/preferences/preferences.routes';
import { createPreferencesService } from './modules/preferences/preferences.service';
import { createContactsSettings } from './modules/settings/contacts.settings';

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
  /** Purges at start, then every hour. Without (tests), call `purge`. */
  runBackgroundJobs?: boolean;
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
    icon: appIconSvg('contacts'),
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
  runBackgroundJobs = false,
}: ContactsAppOptions) {
  // The platform takes the providers, settings and account data, while the modules take the
  // platform's storage, activity and changes: they are reached once requests come in.
  const platform = createPlatform({
    database,
    config: contactsPlatformConfig(config, fetch),
    logger,
    providers: createContactProviders({
      appId: contactsManifest.id,
      appUrl: config.publicUrl,
      contactService: () => contactService,
    }),
    settings: {
      // Read when a request comes in: the services don't exist yet.
      account: createContactsSettings({
        get preferences() {
          return preferencesService;
        },
        get imports() {
          return importService;
        },
        get exports() {
          return contactsExport;
        },
        get phones() {
          return phoneSyncService;
        },
      }),
    },
    accountData: {
      usage: async (accountId) => contactService.usage(accountId),
      export: (accountId) => contactsExport.files(accountId),
      emptyTrash: (accountId) => contactService.emptyTrash(accountId),
    },
    onAccountDeleted: async (accountId) => {
      await contactService.deleteOwnedBy(accountId);
      labelService.deleteForAccount(accountId);
      preferencesService.deleteForAccount(accountId);
      phoneSyncService.deleteForAccount(accountId);
    },
  });
  const labelService = createLabelService({
    providerId: contactsManifest.id,
    labels: createLabelRepository(database),
    changes: platform.changes,
  });
  const preferencesService = createPreferencesService({
    preferences: createPreferencesRepository(database),
    changes: platform.changes,
  });
  const phoneSyncService = createPhoneSyncService({
    phones: createPhoneSyncRepository(database),
  });
  const contactStorage = storage ?? platform.storage;
  const contactService = createContactService({
    contacts: createContactRepository(database, contactStorage.publicUrl),
    storage: contactStorage,
    changes: platform.changes,
    labels: labelService,
    activity: activity ?? platform.activity,
  });

  const importService = createImportService({
    appId: contactsManifest.id,
    contacts: contactService,
  });

  const contactsExport = createContactsExport({
    appId: contactsManifest.id,
    contacts: contactService,
    labels: labelService,
    storage: contactStorage,
  });

  const purge = createPurge({ contacts: contactService, phones: phoneSyncService });
  if (runBackgroundJobs) startPurging(purge, logger);

  const app = createApiApp({
    publicUrl: config.publicUrl,
    routes: [
      platform.routes,
      createLabelRoutes({ labelService, requirePermissions: platform.requirePermissions }),
      createImportRoutes({ importService, requirePermissions: platform.requirePermissions }),
      createPreferencesRoutes({
        preferencesService,
        requirePermissions: platform.requirePermissions,
      }),
      createPhoneSyncRoutes({ phoneSyncService, requirePermissions: platform.requirePermissions }),
    ],
    webClient: config.webRoot
      ? { root: config.webRoot, serverPrefixes: ['/api/', '/.well-known/'] }
      : undefined,
    logger,
  });
  return Object.assign(app, { purge });
}
