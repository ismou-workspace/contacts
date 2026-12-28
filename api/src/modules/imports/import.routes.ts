import type { RequirePermissions } from '@ismou-workspace/app-server';
import { CONTACT_TYPE_ID } from '@ismou-workspace/contacts-contracts';
import {
  CONTACTS_API_PATHS,
  type ContactImport,
  MAX_IMPORT_BYTES,
} from '@ismou-workspace/contacts-contracts/api';
import { typePermission } from '@ismou-workspace/contracts';
import { limitUploadSize } from '@ismou-workspace/server-kit';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { IMPORT_TOO_LARGE, type ImportService } from './import.service';

/** Room for the multipart envelope around the file. */
const MULTIPART_OVERHEAD_BYTES = 64 * 1024;

export interface ImportRoutesOptions {
  importService: ImportService;
  requirePermissions: RequirePermissions;
}

/** Imports, for the session's account. */
export function createImportRoutes({ importService, requirePermissions }: ImportRoutesOptions) {
  const writeContacts = requirePermissions(typePermission(CONTACT_TYPE_ID, 'write'));

  return new Hono()
    .post(
      CONTACTS_API_PATHS.imports,
      writeContacts,
      limitUploadSize(MAX_IMPORT_BYTES + MULTIPART_OVERHEAD_BYTES, IMPORT_TOO_LARGE),
      async (context) => {
        const form = await context.req.formData().catch(() => undefined);
        const file = form?.get('file');
        if (!(file instanceof File)) {
          throw new HTTPException(400, { message: 'Expected a form with the file as `file`.' });
        }
        const imported = await importService.importFile(context.get('current').account.id, file);
        return context.json(imported satisfies ContactImport);
      },
    )
    .delete(CONTACTS_API_PATHS.import, writeContacts, async (context) => {
      const accountId = context.get('current').account.id;
      await importService.undo(accountId, context.req.param('importId'));
      return context.body(null, 204);
    });
}
