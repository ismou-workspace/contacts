import { PlatformProvider, relayed } from '@ismou-workspace/app-react';
import { calendarType, eventType } from '@ismou-workspace/calendar-contracts';
import {
  CONTACT_TYPE_ID,
  type Contact,
  ContactSchema,
  contactFullName,
  contactType,
} from '@ismou-workspace/contacts-contracts';
import {
  CONTACT_PAGE_PATH,
  CONTACTS_API_PATHS,
  type ContactsPreferences,
  type Label,
} from '@ismou-workspace/contacts-contracts/api';
import {
  APP_PROTOCOL_PATHS,
  type AppSessionState,
  CORE_API_PATHS,
  DEFAULT_PREFERENCES,
  type DelegablePermission,
  type Entity,
  fillPath,
  type ProviderSummary,
} from '@ismou-workspace/contracts';
import { driveItemType } from '@ismou-workspace/drive-contracts';
import { emailType, mailboxType } from '@ismou-workspace/mail-contracts';
import { createQueryClient } from '@ismou-workspace/web-kit';
import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { vi } from 'vitest';
import { appRoutes } from '../../src/app.router';
import type { ContactEntity } from '../../src/features/contacts/contact-entity';

/** The signed-in account of the tests, and another. */
export const ME = '1f0c6a52-8a39-4c43-9d55-0f6c1b0e2a11';
export const CAMILLE = '5b9e1f37-2c4d-4e6f-8a1b-3c5d7e9f0a2b';

const accounts = [
  { id: ME, email: 'ada@example.com', name: 'Ada', avatar: seed() },
  { id: CAMILLE, email: 'camille@example.com', name: 'Camille', avatar: seed() },
];

function seed() {
  return { kind: 'generated' as const, seed: crypto.randomUUID() };
}

export const ALL_PERMISSIONS: DelegablePermission[] = [
  'account:read',
  'directory:read',
  `${CONTACT_TYPE_ID}:read`,
  `${CONTACT_TYPE_ID}:write`,
  `${CONTACT_TYPE_ID}:share`,
  'calendar.event:read',
  'mail.email:read',
  'drive.item:read',
];

const OPERATIONS = [
  'list',
  'read',
  'create',
  'update',
  'delete',
  'photo',
  'avatar',
  'star',
  'trash',
  'restore',
];

export function provider(id: string, name: string, overrides: Partial<ProviderSummary> = {}) {
  return {
    id,
    name,
    url: `http://${id}.test/`,
    iconUrl: `http://${id}.test/icon.svg`,
    operations: OPERATIONS,
    available: true,
    consented: true,
    external: id !== 'contacts',
    active: true,
    writable: true,
    ...overrides,
  } satisfies ProviderSummary;
}

/** A contact of the contacts app, owned by the signed-in account, unless told otherwise. */
export function contact(
  data: Partial<Contact> = {},
  envelope: Partial<Omit<ContactEntity, 'data'>> = {},
): ContactEntity {
  const firstName = data.firstName ?? 'Grace';
  const lastName = data.lastName ?? 'Hopper';
  return {
    type: CONTACT_TYPE_ID,
    providerId: 'contacts',
    ownerId: ME,
    id: crypto.randomUUID(),
    parent: null,
    url: null,
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-01T10:00:00.000Z',
    place: null,
    access: { permissions: ['read', 'write', 'share'], via: null },
    ...envelope,
    data: ContactSchema.parse({
      company: null,
      birthday: null,
      avatar: seed(),
      createdBy: { accountId: ME, appId: 'contacts' },
      ...data,
      firstName,
      lastName,
      fullName: contactFullName({ firstName, lastName }),
    }),
  };
}

/** A contact Camille shared, to view only unless told otherwise. */
export const shared = (data: Partial<Contact>, permissions = ['read']) => {
  const id = crypto.randomUUID();
  return contact(data, {
    ownerId: CAMILLE,
    id,
    access: { permissions, via: { type: CONTACT_TYPE_ID, id } },
  });
};

export const label = (name: string, members: ContactEntity[] = []): Label => ({
  id: crypto.randomUUID(),
  name,
  color: 'mint',
  members: members.map(({ providerId, ownerId, id }) => ({ providerId, ownerId, contactId: id })),
});

export interface SentRequest {
  method: string;
  path: string;
  search: URLSearchParams;
  body: unknown;
}

export interface ContactsAppOptions {
  contacts?: ContactEntity[];
  providers?: ProviderSummary[];
  labels?: Label[];
  /** Other types' entities, by type. */
  others?: Record<string, Entity[]>;
  preferences?: Partial<ContactsPreferences>;
  permissions?: DelegablePermission[];
  path?: string;
  /** Answers first: a failure, something slow. */
  intercept?: (request: SentRequest) => Response | undefined;
}

const session = (permissions: DelegablePermission[]): AppSessionState => ({
  status: 'authenticated',
  appId: 'contacts',
  account: accounts[0] as (typeof accounts)[number],
  permissions,
  preferences: DEFAULT_PREFERENCES,
  administrator: false,
  coreUrl: 'http://core.test/',
});

const json = (value: unknown, status = 200) => Response.json(value, { status });
const notFound = () => json({ error: { message: 'Not found.' } }, 404);

/**
 * The web client over a small in-memory platform: the core's entity API through the relay, and the
 * contacts app's labels and preferences. Writes change it, so refetches see them; every request
 * is recorded.
 */
export function renderContactsApp({
  contacts = [],
  providers = [provider('contacts', 'Contacts')],
  labels = [],
  others = {},
  preferences,
  permissions = ALL_PERMISSIONS,
  path = '/all',
  intercept,
}: ContactsAppOptions = {}) {
  const state = { contacts: [...contacts], labels: [...labels], trashed: [] as ContactEntity[] };
  const sent: SentRequest[] = [];
  const entities = relayed(fillPath(CORE_API_PATHS.entities, { type: CONTACT_TYPE_ID }));
  const types = [contactType, calendarType, eventType, mailboxType, emailType, driveItemType];

  const result = (entity: ContactEntity) => ({
    provider: providers.find((one) => one.id === entity.providerId),
    entity,
  });

  function onContact(request: SentRequest, segments: string[]) {
    const { method, body } = request;
    const [providerId = '', ownerId, id, kind, operation] = segments;
    if (segments.length === 1 && method === 'POST') {
      const data = body as Partial<Contact>;
      const created = contact(data, { providerId });
      state.contacts.push(created);
      return json(result(created), 201);
    }
    const all = [...state.contacts, ...state.trashed];
    const found = all.find((one) => one.ownerId === ownerId && one.id === id);
    if (!found) return notFound();
    const at = state.contacts.indexOf(found);
    if (kind === 'operations') {
      if (operation === 'star') {
        found.data = { ...found.data, favorite: (body as { favorite: boolean }).favorite };
      }
      if (operation === 'trash') state.trashed.push(...state.contacts.splice(at, 1));
      if (operation === 'restore') {
        state.contacts.push(...state.trashed.splice(state.trashed.indexOf(found), 1));
      }
      return new Response(null, { status: 204 });
    }
    if (method === 'PATCH') {
      const data = { ...found.data, ...(body as Partial<Contact>) };
      state.contacts[at] = { ...found, data: { ...data, fullName: contactFullName(data) } };
      return json(result(state.contacts[at] as ContactEntity));
    }
    if (method === 'DELETE') {
      state.contacts.splice(at, 1);
      return new Response(null, { status: 204 });
    }
    return json(result(found));
  }

  function onLabels({ method, path: asked, body }: SentRequest) {
    const taken = (name: string, id?: string) =>
      state.labels.some((one) => one.id !== id && one.name.toLowerCase() === name.toLowerCase());
    const conflict = () => json({ error: { message: 'This name is already in use.' } }, 409);
    if (asked === CONTACTS_API_PATHS.labels) {
      if (method === 'GET') return json({ labels: state.labels });
      const input = body as { name: string; color: Label['color'] };
      if (taken(input.name)) return conflict();
      const created: Label = { id: crypto.randomUUID(), members: [], ...input };
      state.labels.push(created);
      return json(created, 201);
    }
    if (asked === CONTACTS_API_PATHS.memberLabels) {
      const { member, labelIds } = body as { member: Label['members'][number]; labelIds: string[] };
      const same = (other: typeof member) => other.contactId === member.contactId;
      state.labels = state.labels.map((one) => ({
        ...one,
        members: [
          ...one.members.filter((other) => !same(other)),
          ...(labelIds.includes(one.id) ? [member] : []),
        ],
      }));
      return json({ labels: state.labels });
    }
    if (asked === CONTACTS_API_PATHS.memberMove) return new Response(null, { status: 204 });
    const id = asked.split('/').at(-1);
    if (method === 'DELETE') {
      state.labels = state.labels.filter((one) => one.id !== id);
      return new Response(null, { status: 204 });
    }
    state.labels = state.labels.map((one) =>
      one.id === id ? { ...one, ...(body as object) } : one,
    );
    return json(state.labels.find((one) => one.id === id));
  }

  function answer(request: SentRequest): Response {
    const early = intercept?.(request);
    if (early) return early;
    const { method, path: asked, search } = request;
    if (asked === APP_PROTOCOL_PATHS.session) return json(session(permissions));
    if (asked === relayed(CORE_API_PATHS.launcher)) {
      return json({
        entries: [],
        bar: { url: 'http://core.test/bar' },
        administers: false,
        opens: ['mailto'],
      });
    }
    if (asked === '/api/core/changes') {
      return new Response(new ReadableStream(), {
        headers: { 'content-type': 'text/event-stream' },
      });
    }
    if (asked === relayed(CORE_API_PATHS.usageSummary)) {
      return json({ usedBytes: 0, totalBytes: null });
    }
    if (asked.startsWith('/api/core/directory')) {
      const ids = search.get('ids')?.split(',');
      const text = search.get('search');
      return json({
        accounts: accounts.filter((one) =>
          ids ? ids.includes(one.id) : text ? one.email.includes(text) : true,
        ),
      });
    }
    if (asked === relayed(CORE_API_PATHS.entityTypes)) return json({ types });
    if (asked.endsWith('/given-shares')) return json({ shares: [] });
    if (asked === entities && method === 'GET') {
      return json({ providers, entities: state.contacts });
    }
    if (asked.startsWith(`${entities}/`)) {
      const segments = asked
        .slice(entities.length + 1)
        .split('/')
        .map(decodeURIComponent);
      return onContact(request, segments);
    }
    if (asked.startsWith('/api/core/entities/')) {
      const type = asked.split('/').at(-1) ?? '';
      return json({
        providers: [provider(type, type)],
        entities: others[type] ?? [],
      });
    }
    if (asked.startsWith('/api/label')) return onLabels(request);
    if (asked === CONTACTS_API_PATHS.preferences) {
      return json({ sortBy: 'first-name', photosInLists: true, ...preferences });
    }
    throw new Error(`Unexpected request: ${method} ${asked}`);
  }

  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input), 'http://web.test');
      const body =
        init?.body instanceof FormData
          ? init.body
          : typeof init?.body === 'string'
            ? (JSON.parse(init.body) as unknown)
            : undefined;
      const request = {
        method: init?.method ?? 'GET',
        path: url.pathname,
        search: url.searchParams,
        body,
      };
      sent.push(request);
      return answer(request);
    }),
  );

  const router = createMemoryRouter(appRoutes, { initialEntries: [path] });
  const queryClient = createQueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <PlatformProvider>
        <RouterProvider router={router} />
      </PlatformProvider>
    </QueryClientProvider>,
  );

  /** The requests made with `method`, to paths holding `part`. */
  const requests = (method: string, part = '') =>
    sent.filter((one) => one.method === method && one.path.includes(part));

  return { router, state, requests, queryClient };
}

export const personPath = ({ providerId, ownerId, id }: ContactEntity) =>
  fillPath(CONTACT_PAGE_PATH, { providerId, ownerId, contactId: id });
