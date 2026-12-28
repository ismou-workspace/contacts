import { randomUUID } from 'node:crypto';
import {
  type CoreActivityClient,
  type CoreStorageClient,
  publicFileUrl,
} from '@ismou-workspace/app-server';
import {
  createTestAppSession,
  createTestCore,
  type ProviderTokenOptions,
} from '@ismou-workspace/app-server/testing';
import { CONTACT_TYPE_ID } from '@ismou-workspace/contacts-contracts';
import {
  type ActivityReport,
  APP_PROTOCOL_PATHS,
  type DelegablePermission,
  fillPath,
} from '@ismou-workspace/contracts';
import { contactsPlatformConfig, createContactsApp } from '../../src/contacts.app';
import { loadContactsConfig } from '../../src/contacts.config';
import { createContactsTestDatabase } from './contacts-test-database';

export const PUBLIC_URL = 'http://localhost:4100';
export const CORE_URL = 'http://localhost:4000';

/** Account ids (the core's UUIDs) of the test accounts. */
export const ADA = '0a7d3c52-6f1e-4b8a-9c2d-1e4f5a6b7c8d';
export const GRACE = '5b9e1f37-2c4d-4e6f-8a1b-3c5d7e9f0a2b';

/** Where the core reaches the contacts app's contacts, as a provider. */
export const PROVIDED_CONTACTS = fillPath(APP_PROTOCOL_PATHS.providedEntities, {
  type: CONTACT_TYPE_ID,
});

export const providedContact = (entityId: string) =>
  fillPath(APP_PROTOCOL_PATHS.providedEntity, { type: CONTACT_TYPE_ID, entityId });

export const providedOperation = (entityId: string, operation: string) =>
  fillPath(APP_PROTOCOL_PATHS.providedOperation, { type: CONTACT_TYPE_ID, entityId, operation });

/** A fake core storage: uploads get fresh file ids, deletions are recorded. */
function createStorageStub() {
  const files = new Map<string, Blob>();
  const uploads: Blob[] = [];
  const deleted: string[] = [];
  const storage: CoreStorageClient = {
    upload: async ({ file, visibility }) => {
      uploads.push(file);
      const id = randomUUID();
      files.set(id, file);
      return {
        id,
        visibility,
        contentType: file.type,
        size: file.size,
        createdAt: new Date().toISOString(),
        publicUrl: storage.publicUrl(id),
      };
    },
    read: async (fileId) => {
      const file = files.get(fileId);
      return file ? new Response(file) : new Response(null, { status: 404 });
    },
    delete: async (fileId) => {
      deleted.push(fileId);
    },
    publicUrl: (fileId) => publicFileUrl(CORE_URL, fileId),
  };
  return { storage, uploads, deleted };
}

type ProviderCallOptions = Omit<ProviderTokenOptions, 'permission'> & {
  permission?: ProviderTokenOptions['permission'];
};

/** The contacts app, its test core, a fake storage and a recorded activity log. */
export function createContactsTest() {
  const database = createContactsTestDatabase();
  const config = loadContactsConfig({ PUBLIC_URL, CORE_URL, WEB_ROOT: 'missing-web-build' });
  const storage = createStorageStub();
  const activities: ActivityReport[] = [];
  const activity: CoreActivityClient = {
    record: async (report) => {
      activities.push(report);
    },
  };
  const core = createTestCore({ coreUrl: CORE_URL, appId: 'contacts' });
  const app = createContactsApp({
    database,
    config,
    storage: storage.storage,
    activity,
    fetch: core.fetch,
  });

  /**
   * A call of the core to the provider, with a token it minted for that one call (by default,
   * Ada's own, through the calendar, with the permission `method` needs).
   */
  async function provider(
    method: string,
    path: string,
    { body, ...token }: ProviderCallOptions & { body?: unknown } = { ownerId: ADA },
  ) {
    const permission =
      token.permission ?? `${CONTACT_TYPE_ID}:${method === 'GET' ? 'read' : 'write'}`;
    const headers = new Headers({
      authorization: `Bearer ${await core.providerToken({ ...token, permission })}`,
    });
    let payload: FormData | string | undefined;
    if (body instanceof FormData) payload = body;
    else if (body !== undefined) {
      headers.set('content-type', 'application/json');
      payload = JSON.stringify(body);
    }
    return app.request(path, { method, headers, body: payload });
  }

  /** Signs an account in; returns the headers a same-origin browser request carries. */
  function signIn(
    accountId: string,
    permissions: DelegablePermission[] = [`${CONTACT_TYPE_ID}:read`, `${CONTACT_TYPE_ID}:write`],
  ) {
    const cookie = createTestAppSession({
      database,
      config: contactsPlatformConfig(config),
      account: {
        id: accountId,
        email: `${accountId}@example.com`,
        name: accountId,
        avatar: { kind: 'generated', seed: randomUUID() },
      },
      permissions,
    });
    return { cookie, origin: PUBLIC_URL };
  }

  /** A request of the web client, with a session's headers. */
  function send(headers: Record<string, string>, method: string, path: string, body?: unknown) {
    return app.request(path, {
      method,
      headers: body === undefined ? headers : { ...headers, 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  return {
    app,
    core,
    database,
    config: contactsPlatformConfig(config),
    storage,
    activities,
    provider,
    signIn,
    send,
  };
}

export type ContactsTest = ReturnType<typeof createContactsTest>;

export async function json<T>(response: Response | Promise<Response>): Promise<T> {
  return (await (await response).json()) as T;
}
