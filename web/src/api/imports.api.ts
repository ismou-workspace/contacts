import { CONTACTS_API_PATHS, ContactImportSchema } from '@ismou-workspace/contacts-contracts/api';
import { fillPath } from '@ismou-workspace/contracts';
import { fetchJson, fetchNoContent } from '@ismou-workspace/web-kit';

export function importFile(file: File) {
  const form = new FormData();
  form.set('file', file);
  return fetchJson(CONTACTS_API_PATHS.imports, ContactImportSchema, { method: 'POST', body: form });
}

/** Removes what that import added. */
export function undoImport(importId: string) {
  return fetchNoContent(fillPath(CONTACTS_API_PATHS.import, { importId }), { method: 'DELETE' });
}
