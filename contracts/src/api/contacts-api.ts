import type { LiveTopic } from '@ismou-workspace/contracts';

/*
 * The contacts app's own API, for its web client: labels. Contacts themselves, of every
 * provider, go through the core (`contacts.contact`, `@ismou-workspace/contacts-contracts`).
 */

export const CONTACTS_API_PATHS = {
  /** GET → `LabelList`; POST `LabelInput` → `Label`. */
  labels: '/api/labels',
  /** PATCH `LabelInput` → `Label`; DELETE → 204. */
  label: '/api/labels/:labelId',
  /** PUT `LabelMembership` → `LabelList`: the labels one contact carries, all of them. */
  memberLabels: '/api/label-members',
  /** POST `LabelMemberMove` → 204: a contact moved to another provider keeps its labels. */
  memberMove: '/api/label-members/move',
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
} as const satisfies Record<string, LiveTopic>;
