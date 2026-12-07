import {
  type AssistantRegistry,
  PlatformProvider,
  relayed,
  useAssistantRegistry,
} from '@ismou-workspace/app-react';
import {
  CONTACT_TYPE_ID,
  type Contact,
  type ContactInput,
  ContactInputSchema,
  contactFieldsOf,
} from '@ismou-workspace/contacts-contracts';
import {
  CONTACT_PAGE_PATH,
  CONTACTS_API_PATHS,
  type Label,
  type LabelInput,
  type LabelMemberMove,
  type LabelMembership,
} from '@ismou-workspace/contacts-contracts/api';
import {
  APP_PROTOCOL_PATHS,
  type AppSessionState,
  CORE_API_PATHS,
  type DelegablePermission,
  type EntityList,
  type EntityResult,
  fillPath,
  type Launcher,
  type ProviderSummary,
} from '@ismou-workspace/contracts';
import { createQueryClient } from '@ismou-workspace/web-kit';
import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { vi } from 'vitest';
import { appRoutes } from '../../src/app.router';
import type { ContactEntity } from '../../src/features/contacts/contact-entity';
import { contactData, ME, providerSummary } from './contact-fixtures';

export const READ_WRITE: DelegablePermission[] = [
  `${CONTACT_TYPE_ID}:read`,
  `${CONTACT_TYPE_ID}:write`,
];
export const READ_ONLY: DelegablePermission[] = [`${CONTACT_TYPE_ID}:read`];

/** The contacts app itself, and a Google bridge without pictures. */
export const CONTACT_PROVIDER = providerSummary('contacts', 'Contacts', {
  url: `${window.location.origin}/`,
  iconUrl: `${window.location.origin}${APP_PROTOCOL_PATHS.icon}`,
});
export const GOOGLE_PROVIDER = providerSummary('google', 'Google', {
  operations: ['list', 'read', 'create', 'update', 'delete'],
});

const LAUNCHER: Launcher = {
  entries: [
    {
      id: 'app-contact',
      kind: 'app',
      name: 'Contacts',
      url: CONTACT_PROVIDER.url,
      iconUrl: CONTACT_PROVIDER.iconUrl,
    },
  ],
  assistant: null,
};

/** Keeps the page's assistant registry for the test to read. */
function AssistantProbe({ holder }: { holder: { registry: AssistantRegistry | null } }) {
  holder.registry = useAssistantRegistry();
  return null;
}

function session(permissions: DelegablePermission[]): AppSessionState {
  return {
    status: 'authenticated',
    appId: 'contacts',
    account: {
      id: ME,
      email: 'ada@example.com',
      name: 'Ada Lovelace',
      avatar: { kind: 'generated', seed: '7b6e2d1c-3f4a-4b5c-8d9e-0a1b2c3d4e5f' },
    },
    permissions,
    preferences: { locale: 'en' },
    administrator: false,
    coreUrl: 'http://core.test/',
  };
}

/** One request the client made: what the fake platform saw. */
export interface SentRequest {
  method: string;
  path: string;
  search: URLSearchParams;
  body: unknown;
}

export interface RenderContactsAppOptions {
  permissions?: DelegablePermission[];
  providers?: ProviderSummary[];
  contacts?: ContactEntity[];
  labels?: Label[];
  /** Where the app opens. */
  path?: string;
}

const ENTITIES = relayed(fillPath(CORE_API_PATHS.entities, { type: CONTACT_TYPE_ID }));

function matches(contact: ContactEntity, search: string) {
  const { firstName, lastName, email, company } = contact.data;
  return [firstName, lastName, email, company].some((value) =>
    value?.toLowerCase().includes(search.toLowerCase()),
  );
}

/** What a provider stores of the input, as the contacts app does. */
function fromInput(input: ContactInput, previous: Contact): Contact {
  const { avatar, createdBy, ...stored } = previous;
  return {
    ...contactFieldsOf(ContactInputSchema.parse(input), stored),
    avatar,
    createdBy,
  };
}

/**
 * Renders the contact web client over a small in-memory platform: the core's entity API (through
 * the relay), the contacts app's labels, the session and the launcher. Mutations change it, so
 * refetches see them; every request is recorded.
 */
export function renderContactsApp({
  permissions = READ_WRITE,
  providers = [CONTACT_PROVIDER],
  contacts: initialContacts = [],
  labels: initialLabels = [],
  path = '/',
}: RenderContactsAppOptions = {}) {
  const state = { contacts: [...initialContacts], labels: [...initialLabels] };
  const sent: SentRequest[] = [];
  const providerById = (id: string) => providers.find((provider) => provider.id === id);
  const result = (entity: ContactEntity): EntityResult<Contact> => ({
    provider: providerById(entity.providerId) ?? CONTACT_PROVIDER,
    entity,
  });

  function handleEntities(
    method: string,
    segments: string[],
    search: URLSearchParams,
    body: unknown,
  ) {
    const [providerId = '', ownerId, entityId, operations, operation] = segments;
    if (segments.length === 0 && method === 'GET') {
      const query = search.get('search') ?? '';
      return Response.json({
        providers,
        entities: state.contacts.filter((contact) => matches(contact, query)),
      } satisfies EntityList<Contact>);
    }
    if (segments.length === 1 && method === 'POST') {
      const id = crypto.randomUUID();
      const created: ContactEntity = {
        type: CONTACT_TYPE_ID,
        providerId,
        ownerId: ME,
        id,
        parent: null,
        url: providerId === 'contacts' ? null : `http://${providerId}.test/contacts/${id}`,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        access: { permissions: ['read', 'write', 'share'], via: null },
        data: fromInput(
          body as ContactInput,
          contactData({ createdBy: { accountId: ME, appId: 'contacts' } }),
        ),
      };
      state.contacts.push(created);
      return Response.json(result(created), { status: 201 });
    }
    const index = state.contacts.findIndex(
      (contact) =>
        contact.providerId === providerId && contact.ownerId === ownerId && contact.id === entityId,
    );
    const contact = state.contacts[index];
    if (!contact) return Response.json({ error: { message: 'Not found.' } }, { status: 404 });
    if (operations === 'operations') {
      if (operation === 'avatar') {
        const { seed } = body as { seed: string };
        state.contacts[index] = {
          ...contact,
          data: { ...contact.data, avatar: { kind: 'generated', seed } },
        };
      }
      return new Response(null, { status: 204 });
    }
    if (method === 'PATCH') {
      const updated = { ...contact, data: fromInput(body as ContactInput, contact.data) };
      state.contacts[index] = updated;
      return Response.json(result(updated));
    }
    if (method === 'DELETE') {
      state.contacts.splice(index, 1);
      return new Response(null, { status: 204 });
    }
    return Response.json(result(contact));
  }

  function handleLabels(method: string, path: string, body: unknown) {
    if (path === CONTACTS_API_PATHS.labels && method === 'GET') {
      return Response.json({ labels: state.labels });
    }
    if (path === CONTACTS_API_PATHS.labels && method === 'POST') {
      const created: Label = {
        id: crypto.randomUUID(),
        ...(body as Required<LabelInput>),
        members: [],
      };
      state.labels.push(created);
      return Response.json(created, { status: 201 });
    }
    if (path === CONTACTS_API_PATHS.memberLabels) {
      const { member, labelIds } = body as LabelMembership;
      const same = (other: LabelMembership['member']) =>
        other.providerId === member.providerId &&
        other.ownerId === member.ownerId &&
        other.contactId === member.contactId;
      state.labels = state.labels.map((label) => ({
        ...label,
        members: [
          ...label.members.filter((other) => !same(other)),
          ...(labelIds.includes(label.id) ? [member] : []),
        ],
      }));
      return Response.json({ labels: state.labels });
    }
    if (path === CONTACTS_API_PATHS.memberMove) {
      const { from, to } = body as LabelMemberMove;
      state.labels = state.labels.map((label) => ({
        ...label,
        members: label.members.flatMap((member) =>
          member.providerId === from.providerId &&
          member.ownerId === from.ownerId &&
          member.contactId === from.contactId
            ? to
              ? [to]
              : []
            : [member],
        ),
      }));
      return new Response(null, { status: 204 });
    }
    const labelId = path.slice(CONTACTS_API_PATHS.labels.length + 1);
    if (method === 'DELETE') {
      state.labels = state.labels.filter((label) => label.id !== labelId);
      return new Response(null, { status: 204 });
    }
    state.labels = state.labels.map((label) =>
      label.id === labelId ? { ...label, ...(body as Required<LabelInput>) } : label,
    );
    return Response.json(state.labels.find((label) => label.id === labelId));
  }

  const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
    const url = new URL(String(input), 'http://web.test');
    const method = init?.method ?? 'GET';
    const body =
      init?.body instanceof FormData
        ? init.body
        : typeof init?.body === 'string'
          ? (JSON.parse(init.body) as unknown)
          : undefined;
    sent.push({ method, path: url.pathname, search: url.searchParams, body });
    if (url.pathname === APP_PROTOCOL_PATHS.session) return Response.json(session(permissions));
    if (url.pathname === relayed(CORE_API_PATHS.launcher)) return Response.json(LAUNCHER);
    if (url.pathname === ENTITIES || url.pathname.startsWith(`${ENTITIES}/`)) {
      const segments = url.pathname
        .slice(ENTITIES.length)
        .split('/')
        .filter(Boolean)
        .map(decodeURIComponent);
      return handleEntities(method, segments, url.searchParams, body);
    }
    if (url.pathname.startsWith('/api/label')) return handleLabels(method, url.pathname, body);
    throw new Error(`Unexpected request: ${method} ${url.pathname}`);
  });
  vi.stubGlobal('fetch', fetchMock);

  const router = createMemoryRouter(appRoutes, { initialEntries: [path] });
  const holder: { registry: AssistantRegistry | null } = { registry: null };
  render(
    <QueryClientProvider client={createQueryClient()}>
      <PlatformProvider>
        <AssistantProbe holder={holder} />
        <RouterProvider router={router} />
      </PlatformProvider>
    </QueryClientProvider>,
  );

  /** The requests made with `method`, to paths starting with `prefix`. */
  const requests = (method: string, prefix = '') =>
    sent.filter((request) => request.method === method && request.path.startsWith(prefix));

  /** What the page tells the platform's assistant, and runs when it asks. */
  const assistant = () => {
    if (!holder.registry) throw new Error('No assistant registry.');
    return holder.registry;
  };

  return { router, state, requests, assistant };
}

/** Where the relay reaches one contact. */
export function relayedContactPath(contact: Pick<ContactEntity, 'providerId' | 'ownerId' | 'id'>) {
  return relayed(
    fillPath(CORE_API_PATHS.entity, {
      type: CONTACT_TYPE_ID,
      providerId: contact.providerId,
      ownerId: contact.ownerId,
      entityId: contact.id,
    }),
  );
}

/** The contact web page of one contact. */
export function contactPagePath(contact: Pick<ContactEntity, 'providerId' | 'ownerId' | 'id'>) {
  return fillPath(CONTACT_PAGE_PATH, {
    providerId: contact.providerId,
    ownerId: contact.ownerId,
    contactId: contact.id,
  });
}
