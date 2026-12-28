import type { LiveTopic } from '@ismou-workspace/contracts';

/*
 * The contacts app's own API, for its web client and the phone: labels, preferences, imports and
 * what the phones report. Contacts themselves, of every provider, go through the core
 * (`contacts.contact`, `@ismou-workspace/contacts-contracts`).
 */

export const CONTACTS_API_PATHS = {
  /** GET → `LabelList`; POST `LabelInput` → `Label` (409 on a name already used). */
  labels: '/api/labels',
  /** PATCH `LabelInput` → `Label` (409 likewise); DELETE → 204. */
  label: '/api/labels/:labelId',
  /** PUT `LabelMembership` → `LabelList`: the labels one contact carries, all of them. */
  memberLabels: '/api/label-members',
  /** POST `LabelMemberMove` → 204: a contact moved to another provider keeps its labels. */
  memberMove: '/api/label-members/move',
  /** GET → `ContactsPreferences`. Changed in Settings only. */
  preferences: '/api/preferences',
  /** POST multipart `file` → `ContactImport`. */
  imports: '/api/imports',
  /** DELETE → 204: removes what that import added. */
  import: '/api/imports/:importId',
  /** PUT `PhoneSyncReport` → 204; DELETE → 204. Called by the phone app. */
  phoneSync: '/api/phone-syncs/:deviceId',
} as const;

/** The contact web client's page of one contact, of any provider. */
export const CONTACT_PAGE_PATH = '/contacts/:providerId/:ownerId/:contactId';

/**
 * The live-update topics of the contacts app's own data (see the SDK's live updates): each is
 * the root of its query keys in the web client, reported by the server when that data changes.
 */
export const CONTACTS_TOPICS = {
  /** The account's labels and what they hold. */
  labels: 'labels',
  preferences: 'preferences',
} as const satisfies Record<string, LiveTopic>;
