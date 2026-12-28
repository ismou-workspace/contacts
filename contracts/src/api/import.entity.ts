import { z } from 'zod';

/** What an import of a `.vcf` or `.csv` file made. */
export const ContactImportSchema = z.object({
  /** `null` when nothing was found: there is nothing to take back. */
  id: z.uuidv4().nullable(),
  imported: z.int().min(0),
  skipped: z.int().min(0),
});

export type ContactImport = z.infer<typeof ContactImportSchema>;

export const MAX_IMPORT_BYTES = 10 * 1024 * 1024;
export const MAX_IMPORT_CONTACTS = 5000;
