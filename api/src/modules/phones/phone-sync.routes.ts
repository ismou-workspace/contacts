import type { RequirePermissions } from '@ismou-workspace/app-server';
import { CONTACT_TYPE_ID } from '@ismou-workspace/contacts-contracts';
import {
  CONTACTS_API_PATHS,
  PhoneDeviceIdSchema,
  PhoneSyncReportSchema,
} from '@ismou-workspace/contacts-contracts/api';
import { typePermission } from '@ismou-workspace/contracts';
import { validate } from '@ismou-workspace/server-kit';
import { Hono } from 'hono';
import { z } from 'zod';
import type { PhoneSyncService } from './phone-sync.service';

const DeviceSchema = z.object({ deviceId: PhoneDeviceIdSchema });

export interface PhoneSyncRoutesOptions {
  phoneSyncService: PhoneSyncService;
  requirePermissions: RequirePermissions;
}

/** What the phone app reports of its synchronisation, with its own session. */
export function createPhoneSyncRoutes({
  phoneSyncService,
  requirePermissions,
}: PhoneSyncRoutesOptions) {
  const readContacts = requirePermissions(typePermission(CONTACT_TYPE_ID, 'read'));

  return new Hono()
    .put(
      CONTACTS_API_PATHS.phoneSync,
      readContacts,
      validate('param', DeviceSchema),
      validate('json', PhoneSyncReportSchema),
      (context) => {
        const accountId = context.get('current').account.id;
        const { deviceId } = context.req.valid('param');
        phoneSyncService.report(accountId, deviceId, context.req.valid('json'));
        return context.body(null, 204);
      },
    )
    .delete(
      CONTACTS_API_PATHS.phoneSync,
      readContacts,
      validate('param', DeviceSchema),
      (context) => {
        const accountId = context.get('current').account.id;
        phoneSyncService.forget(accountId, context.req.valid('param').deviceId);
        return context.body(null, 204);
      },
    );
}
