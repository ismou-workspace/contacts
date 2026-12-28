import type { ProviderCall, ToolContext, TypeProvider } from '@ismou-workspace/app-server';
import {
  AddContactSchema,
  ChangeContactSchema,
  ContactInputSchema,
  ContactStarSchema,
  contactInputOf,
} from '@ismou-workspace/contacts-contracts';
import type { ToolResult } from '@ismou-workspace/contracts';
import { z } from 'zod';
import type { ContactEnvelope } from './contact.envelope';
import type { ContactRecord } from './contact.repository';
import type { ContactService } from './contact.service';

export interface ContactToolsOptions {
  service: () => ContactService;
  envelope: ContactEnvelope;
}

/** The target of a tool of `target: "entity"`: the platform checked there is one. */
const targetOf = ({ entityId }: ToolContext) => entityId as string;

/**
 * The tools of `contacts.contact`: each answers the contact as it is now and the call that
 * takes it back.
 */
export function createContactTools({
  service,
  envelope,
}: ContactToolsOptions): NonNullable<TypeProvider['tools']> {
  const answer = (call: ProviderCall, contact: ContactRecord) =>
    envelope.one(call.actorId, contact);

  return {
    async add(call, { input }): Promise<ToolResult> {
      const fields = ContactInputSchema.parse(AddContactSchema.parse(input));
      const contact = service().create(
        call.ownerId,
        { accountId: call.actorId, appId: call.appId },
        fields,
      );
      return {
        entity: answer(call, contact),
        undo: { tool: 'remove', entity: contact.id, input: {} },
      };
    },

    async change(call, tool): Promise<ToolResult> {
      const id = targetOf(tool);
      const patch = ChangeContactSchema.parse(tool.input);
      const before = contactInputOf(service().getContact(call.ownerId, id).data);
      const contact = service().update(call.ownerId, id, patch);
      const old = Object.fromEntries(
        Object.keys(patch).map((key) => [key, before[key as keyof typeof before] ?? null]),
      );
      return {
        entity: answer(call, contact),
        undo: { tool: 'change', entity: id, input: z.record(z.string(), z.json()).parse(old) },
      };
    },

    async favorite(call, tool): Promise<ToolResult> {
      const id = targetOf(tool);
      const { favorite } = ContactStarSchema.parse(tool.input);
      const was = service().star(call.ownerId, id, call.actorId, favorite);
      return {
        entity: answer(call, service().getContact(call.ownerId, id)),
        undo: { tool: 'favorite', entity: id, input: { favorite: was } },
      };
    },

    async remove(call, tool): Promise<ToolResult> {
      const id = targetOf(tool);
      service().trash(call.ownerId, id, call.actorId);
      // No entity in the answer: the platform reports it gone.
      return { undo: { tool: 'restore', entity: id, input: {} } };
    },

    async restore(call, tool): Promise<ToolResult> {
      return { entity: answer(call, service().restore(call.ownerId, targetOf(tool))) };
    },
  };
}
