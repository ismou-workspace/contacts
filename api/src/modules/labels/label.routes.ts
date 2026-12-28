import type { RequirePermissions } from '@ismou-workspace/app-server';
import { CONTACT_TYPE_ID } from '@ismou-workspace/contacts-contracts';
import {
  CONTACTS_API_PATHS,
  type Label,
  LabelInputSchema,
  type LabelList,
  LabelMemberMoveSchema,
  LabelMembershipSchema,
} from '@ismou-workspace/contacts-contracts/api';
import { typePermission } from '@ismou-workspace/contracts';
import { validate } from '@ismou-workspace/server-kit';
import { Hono } from 'hono';
import type { LabelService } from './label.service';

export interface LabelRoutesOptions {
  labelService: LabelService;
  requirePermissions: RequirePermissions;
}

/**
 * The contact web client's labels (`CONTACTS_API_PATHS`), for the session's account. Labelling
 * changes no contact: reading contacts is enough to organize them.
 */
export function createLabelRoutes({ labelService, requirePermissions }: LabelRoutesOptions) {
  const readContacts = requirePermissions(typePermission(CONTACT_TYPE_ID, 'read'));

  // Each guard brings `current` into the Hono variables of the handlers after it.
  return new Hono()
    .get(CONTACTS_API_PATHS.labels, readContacts, (context) => {
      const labels = labelService.list(context.get('current').account.id);
      return context.json({ labels } satisfies LabelList);
    })
    .post(
      CONTACTS_API_PATHS.labels,
      readContacts,
      validate('json', LabelInputSchema),
      (context) => {
        const label = labelService.create(
          context.get('current').account.id,
          context.req.valid('json'),
        );
        return context.json(label satisfies Label, 201);
      },
    )
    .patch(
      CONTACTS_API_PATHS.label,
      readContacts,
      validate('json', LabelInputSchema),
      (context) => {
        const label = labelService.update(
          context.get('current').account.id,
          context.req.param('labelId'),
          context.req.valid('json'),
        );
        return context.json(label satisfies Label);
      },
    )
    .delete(CONTACTS_API_PATHS.label, readContacts, (context) => {
      labelService.delete(context.get('current').account.id, context.req.param('labelId'));
      return context.body(null, 204);
    })
    .put(
      CONTACTS_API_PATHS.memberLabels,
      readContacts,
      validate('json', LabelMembershipSchema),
      (context) => {
        const { member, labelIds } = context.req.valid('json');
        const labels = labelService.setMemberLabels(
          context.get('current').account.id,
          member,
          labelIds,
        );
        return context.json({ labels } satisfies LabelList);
      },
    )
    .post(
      CONTACTS_API_PATHS.memberMove,
      readContacts,
      validate('json', LabelMemberMoveSchema),
      (context) => {
        const { from, to } = context.req.valid('json');
        labelService.moveMember(context.get('current').account.id, from, to);
        return context.body(null, 204);
      },
    );
}
