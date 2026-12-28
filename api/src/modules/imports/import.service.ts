import { randomUUID } from 'node:crypto';
import { type ContactFields, ContactInputSchema } from '@ismou-workspace/contacts-contracts';
import {
  type ContactImport,
  MAX_IMPORT_BYTES,
  MAX_IMPORT_CONTACTS,
} from '@ismou-workspace/contacts-contracts/api';
import { type ReadContact, readCsv, readVcards } from '@ismou-workspace/contacts-contracts/files';
import { uploadTooLarge } from '@ismou-workspace/server-kit';
import { HTTPException } from 'hono/http-exception';
import type { ContactService } from '../contacts/contact.service';

/** How long an import can be taken back: past it, people have worked on its contacts. */
export const IMPORT_UNDO_MS = 24 * 60 * 60 * 1000;

/** A vCard says so early; a file's name is never trusted. */
const VCARD_LOOKED_FOR_IN = 1000;

export const IMPORT_TOO_LARGE = `The file must not exceed ${MAX_IMPORT_BYTES / (1024 * 1024)} MB.`;

export interface ImportServiceOptions {
  /** The contacts app's manifest id: imports make its own contacts. */
  appId: string;
  contacts: Pick<
    ContactService,
    'createImported' | 'listByImport' | 'deleteByImport' | 'uploadPhoto'
  >;
}

/** Contacts made from a `.vcf` or `.csv` file, and taken back. */
export function createImportService({ appId, contacts }: ImportServiceOptions) {
  return {
    async importFile(accountId: string, file: Blob): Promise<ContactImport> {
      if (file.size > MAX_IMPORT_BYTES) throw uploadTooLarge(MAX_IMPORT_BYTES, IMPORT_TOO_LARGE);
      const text = await file.text();
      const isVcard = text.slice(0, VCARD_LOOKED_FOR_IN).toUpperCase().includes('BEGIN:VCARD');
      const read = isVcard ? readVcards(text) : readCsv(text);
      if (read.contacts.length > MAX_IMPORT_CONTACTS) {
        throw new HTTPException(422, {
          message: `This file has more than ${MAX_IMPORT_CONTACTS.toLocaleString('en')} contacts. Split it.`,
        });
      }

      const fields: ContactFields[] = [];
      const photos: ReadContact['photo'][] = [];
      let { skipped } = read;
      for (const { input, photo } of read.contacts) {
        const parsed = ContactInputSchema.safeParse(input);
        if (!parsed.success) {
          skipped++;
          continue;
        }
        fields.push(parsed.data);
        photos.push(photo);
      }
      if (fields.length === 0) return { id: null, imported: 0, skipped };

      const id = randomUUID();
      const createdBy = { accountId, appId };
      const made = contacts.createImported(accountId, createdBy, id, fields);
      // One at a time: an address book of photos must not fill the memory.
      for (const [index, contact] of made.entries()) {
        const photo = photos[index];
        if (!photo) continue;
        const image = new Blob([new Uint8Array(photo.bytes)], { type: photo.type });
        // A photo that isn't one leaves the generated face.
        await contacts.uploadPhoto(accountId, contact.id, image).catch(() => undefined);
      }
      return { id, imported: made.length, skipped };
    },

    async undo(accountId: string, importId: string): Promise<void> {
      const [first] = contacts.listByImport(accountId, importId);
      if (!first) throw new HTTPException(404, { message: 'Import not found.' });
      if (Date.now() - Date.parse(first.createdAt) > IMPORT_UNDO_MS) {
        throw new HTTPException(410, { message: 'This import can no longer be undone.' });
      }
      await contacts.deleteByImport(accountId, importId);
    },
  };
}

export type ImportService = ReturnType<typeof createImportService>;
