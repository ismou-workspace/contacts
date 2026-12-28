import { z } from 'zod';

export const CONTACT_SORTS = ['first-name', 'last-name'] as const;
export type ContactSort = (typeof CONTACT_SORTS)[number];

export const ContactsPreferencesSchema = z.object({
  sortBy: z.enum(CONTACT_SORTS),
  photosInLists: z.boolean(),
});

export type ContactsPreferences = z.infer<typeof ContactsPreferencesSchema>;
