import type { ProviderCall, Providers, TypeProvider } from '@ismou-workspace/app-server';
import {
  CONTACT_OPERATIONS,
  CONTACT_TYPE_ID,
  ContactInputSchema,
  ContactListParamsSchema,
  ContactPatchSchema,
  ContactStarSchema,
} from '@ismou-workspace/contacts-contracts';
import {
  AvatarRegenerationSchema,
  isAcceptedImageType,
  MAX_IMAGE_UPLOAD_BYTES,
} from '@ismou-workspace/contracts';
import { uploadTooLarge } from '@ismou-workspace/server-kit';
import { HTTPException } from 'hono/http-exception';
import type { z } from 'zod';
import { createContactEnvelope } from './contact.envelope';
import type { ContactRecord } from './contact.repository';
import type { ContactService } from './contact.service';
import { createContactTools } from './contact.tools';

/** Room for the multipart envelope around the photo (boundaries, part headers). */
const MULTIPART_OVERHEAD_BYTES = 64 * 1024;
const PHOTO_TOO_LARGE = `The photo must not exceed ${MAX_IMAGE_UPLOAD_BYTES / (1024 * 1024)} MB.`;

export interface ContactProvidersOptions {
  /** The contacts app's manifest id: its contacts' provider. */
  appId: string;
  /** The contacts app's public origin: each contact's page is there. */
  appUrl: string;
  /**
   * The contacts, once the app serves requests: the platform needs its providers before the
   * service exists.
   */
  contactService: () => ContactService;
}

/** What a consumer sent, validated with the type package's schema: a 400 saying what is wrong. */
function parseOrRefuse<Schema extends z.ZodType>(schema: Schema, value: unknown): z.output<Schema> {
  const parsed = schema.safeParse(value);
  if (parsed.success) return parsed.data;
  const message = parsed.error.issues
    .map((issue) =>
      issue.path.length ? `${issue.path.join('.')}: ${issue.message}` : issue.message,
    )
    .join('; ');
  throw new HTTPException(400, { message });
}

const readJson = (request: Request): Promise<unknown> =>
  request.json().catch(() => {
    throw new HTTPException(400, { message: 'Expected a JSON body.' });
  });

function requireMethod(request: Request, method: string): void {
  if (request.method !== method) {
    throw new HTTPException(405, { message: `This operation takes ${method}.` });
  }
}

/** The photo of a `photo` operation: one accepted image of at most `MAX_IMAGE_UPLOAD_BYTES`. */
async function photoOf(request: Request): Promise<File> {
  const length = Number(request.headers.get('content-length'));
  if (length > MAX_IMAGE_UPLOAD_BYTES + MULTIPART_OVERHEAD_BYTES) {
    throw uploadTooLarge(MAX_IMAGE_UPLOAD_BYTES, PHOTO_TOO_LARGE);
  }
  const form = await request.formData().catch(() => {
    throw new HTTPException(400, { message: 'Expected a form with the photo as `file`.' });
  });
  const file = form.get('file');
  if (!(file instanceof File)) {
    throw new HTTPException(400, { message: 'Expected a form with the photo as `file`.' });
  }
  if (!isAcceptedImageType(file.type)) {
    throw new HTTPException(415, { message: 'The photo must be a PNG, JPEG or WebP image.' });
  }
  if (file.size > MAX_IMAGE_UPLOAD_BYTES)
    throw uploadTooLarge(MAX_IMAGE_UPLOAD_BYTES, PHOTO_TOO_LARGE);
  return file;
}

/**
 * The contacts app's contacts, provided as `contacts.contact` to every consumer (its own web
 * client included, through the core): each call answers for its owner only, and `within` a
 * shared contact, for that contact only. The acting account and app are the creators.
 */
export function createContactProviders({
  appId,
  appUrl,
  contactService: service,
}: ContactProvidersOptions): Providers {
  const envelope = createContactEnvelope({
    appId,
    appUrl,
    favoritesOf: (accountId) => service().favoritesOf(accountId),
  });
  const toEntity = ({ actorId }: ProviderCall, contact: ContactRecord) =>
    envelope.one(actorId, contact);

  /** The owner's contacts the call reaches: all of them, or the shared one only. */
  function reached(call: ProviderCall, search: string | undefined): ContactRecord[] {
    const { ownerId, within } = call;
    if (!within) return service().list(ownerId, search);
    if (within.type !== CONTACT_TYPE_ID) return [];
    return service()
      .list(ownerId, search)
      .filter((contact) => contact.id === within.id);
  }

  const provider: TypeProvider = {
    async list(call, params) {
      const { search, limit } = parseOrRefuse(ContactListParamsSchema, params);
      return envelope.many(call.actorId, reached(call, search || undefined).slice(0, limit));
    },

    async read(call, contactId) {
      return toEntity(call, service().getContact(call.ownerId, contactId));
    },

    async create(call, _parentId, input) {
      const fields = parseOrRefuse(ContactInputSchema, await input.json());
      const createdBy = { accountId: call.actorId, appId: call.appId };
      return toEntity(call, service().create(call.ownerId, createdBy, fields));
    },

    async update(call, contactId, { input }) {
      // A contact has no parent: there is nothing to move it to.
      if (!input) return toEntity(call, service().getContact(call.ownerId, contactId));
      const patch = parseOrRefuse(ContactPatchSchema, await input.json());
      return toEntity(call, service().update(call.ownerId, contactId, patch));
    },

    async delete({ ownerId, actorId }, contactId) {
      await service().delete(ownerId, contactId, actorId);
    },

    operations: {
      async [CONTACT_OPERATIONS.photo]({ ownerId }, contactId, request) {
        requireMethod(request, 'PUT');
        service().getContact(ownerId, contactId);
        await service().uploadPhoto(ownerId, contactId, await photoOf(request));
        return new Response(null, { status: 204 });
      },

      async [CONTACT_OPERATIONS.avatar]({ ownerId }, contactId, request) {
        requireMethod(request, 'POST');
        const { seed } = parseOrRefuse(AvatarRegenerationSchema, await readJson(request));
        await service().regenerateAvatar(ownerId, contactId, seed);
        return new Response(null, { status: 204 });
      },

      async [CONTACT_OPERATIONS.star]({ ownerId, actorId }, contactId, request) {
        requireMethod(request, 'POST');
        const { favorite } = parseOrRefuse(ContactStarSchema, await readJson(request));
        service().star(ownerId, contactId, actorId, favorite);
        return new Response(null, { status: 204 });
      },

      async [CONTACT_OPERATIONS.trash]({ ownerId, actorId }, contactId, request) {
        requireMethod(request, 'POST');
        service().trash(ownerId, contactId, actorId);
        return new Response(null, { status: 204 });
      },

      async [CONTACT_OPERATIONS.restore]({ ownerId }, contactId, request) {
        requireMethod(request, 'POST');
        service().restore(ownerId, contactId);
        return new Response(null, { status: 204 });
      },
    },

    tools: createContactTools({ service, envelope }),
  };

  return { [CONTACT_TYPE_ID]: provider };
}
