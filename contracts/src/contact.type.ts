import { AvatarSchema, defineEntityType } from '@ismou-workspace/contracts';
import { z } from 'zod';

/*
 * `contacts.contact`: a person, whoever provides it (the contacts app, a Google bridge). Every
 * provider serves these fields; pictures (`photo`, `avatar`) are operations a provider may
 * leave out.
 *
 * Version 2 holds what a phone's address book holds: every part of the name, several emails,
 * phones, addresses, websites, dates and relations, each with its type, and a note. Version 1's
 * `email` and `phone` stay: the first of `emails` and `phones`, for those reading version 1.
 */

export const CONTACT_TYPE_ID = 'contacts.contact';

/** What a value's `type` may be; `custom` takes its words from `label`. */
export const CONTACT_EMAIL_TYPES = ['home', 'work', 'mobile', 'other', 'custom'] as const;
export const CONTACT_PHONE_TYPES = [
  'mobile',
  'home',
  'work',
  'main',
  'workMobile',
  'homeFax',
  'workFax',
  'pager',
  'other',
  'custom',
] as const;
export const CONTACT_ADDRESS_TYPES = ['home', 'work', 'other', 'custom'] as const;
export const CONTACT_WEBSITE_TYPES = [
  'homepage',
  'blog',
  'profile',
  'home',
  'work',
  'other',
  'custom',
] as const;
/** The birthday has a field of its own (`birthday`). */
export const CONTACT_DATE_TYPES = ['anniversary', 'other', 'custom'] as const;
export const CONTACT_RELATION_TYPES = [
  'spouse',
  'partner',
  'domesticPartner',
  'child',
  'parent',
  'mother',
  'father',
  'brother',
  'sister',
  'relative',
  'friend',
  'manager',
  'assistant',
  'referredBy',
  'custom',
] as const;

export type ContactEmailType = (typeof CONTACT_EMAIL_TYPES)[number];
export type ContactPhoneType = (typeof CONTACT_PHONE_TYPES)[number];
export type ContactAddressType = (typeof CONTACT_ADDRESS_TYPES)[number];
export type ContactWebsiteType = (typeof CONTACT_WEBSITE_TYPES)[number];
export type ContactDateType = (typeof CONTACT_DATE_TYPES)[number];
export type ContactRelationType = (typeof CONTACT_RELATION_TYPES)[number];

/** At most this many of each kind of value (emails, phones...). */
export const CONTACT_LIST_MAX = 20;

// Data -----------------------------------------------------------------------------------------

/** The words of a `custom` type ("Holidays"); `null` for the other types. */
const LabelSchema = z.string().nullable().default(null);

export const ContactEmailSchema = z.object({
  address: z.string(),
  type: z.enum(CONTACT_EMAIL_TYPES),
  label: LabelSchema,
});

export const ContactPhoneSchema = z.object({
  number: z.string(),
  type: z.enum(CONTACT_PHONE_TYPES),
  label: LabelSchema,
});

export const ContactAddressSchema = z.object({
  street: z.string().nullable(),
  poBox: z.string().nullable(),
  neighborhood: z.string().nullable(),
  city: z.string().nullable(),
  region: z.string().nullable(),
  postalCode: z.string().nullable(),
  country: z.string().nullable(),
  type: z.enum(CONTACT_ADDRESS_TYPES),
  label: LabelSchema,
});

export const ContactWebsiteSchema = z.object({
  url: z.string(),
  type: z.enum(CONTACT_WEBSITE_TYPES),
  label: LabelSchema,
});

/**
 * A date whose year may be unknown: `YYYY-MM-DD`, or `--MM-DD` (ISO 8601's notation for a date
 * without a year, vCard's too). With a year, it may be a guess.
 */
export const PartialDateSchema = z.union([
  z.iso.date(),
  z
    .string()
    .regex(/^--\d{2}-\d{2}$/)
    .refine((value) => {
      const month = Number(value.slice(2, 4));
      const day = Number(value.slice(5, 7));
      // Year 2000 is a leap year: February 29th is a date without a year.
      const date = new Date(Date.UTC(2000, month - 1, day));
      return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
    }, 'Expected a date'),
]);

/** `YYYY-MM-DD`, or `--MM-DD` when the year is unknown. */
export const ContactDateSchema = z.object({
  date: PartialDateSchema,
  type: z.enum(CONTACT_DATE_TYPES),
  label: LabelSchema,
});

export const ContactRelationSchema = z.object({
  name: z.string(),
  type: z.enum(CONTACT_RELATION_TYPES),
  label: LabelSchema,
});

export type ContactEmail = z.infer<typeof ContactEmailSchema>;
export type ContactPhone = z.infer<typeof ContactPhoneSchema>;
export type ContactAddress = z.infer<typeof ContactAddressSchema>;
export type ContactWebsite = z.infer<typeof ContactWebsiteSchema>;
export type ContactDate = z.infer<typeof ContactDateSchema>;
export type ContactRelation = z.infer<typeof ContactRelationSchema>;

/** Who created a contact, and through which app (its manifest id): kept for the contact's life. */
export const ContactProvenanceSchema = z.object({
  accountId: z.string(),
  appId: z.string().min(1),
});

export type ContactProvenance = z.infer<typeof ContactProvenanceSchema>;

const nullableText = z.string().nullable().default(null);
const listOf = <Item extends z.ZodType>(item: Item) => z.array(item).default([]);

const ContactDataSchema = z.object({
  prefix: nullableText,
  firstName: z.string(),
  middleName: nullableText,
  lastName: z.string(),
  suffix: nullableText,
  nickname: nullableText,
  phoneticFirstName: nullableText,
  phoneticMiddleName: nullableText,
  phoneticLastName: nullableText,
  /** The first of `emails` (version 1). */
  email: z.email().nullable(),
  emails: listOf(ContactEmailSchema),
  /** The first of `phones` (version 1). */
  phone: z.string().nullable(),
  phones: listOf(ContactPhoneSchema),
  addresses: listOf(ContactAddressSchema),
  company: z.string().nullable(),
  department: nullableText,
  jobTitle: nullableText,
  /** `YYYY-MM-DD`, or `--MM-DD` when the year is unknown; the month and day are what count. */
  birthday: PartialDateSchema.nullable(),
  dates: listOf(ContactDateSchema),
  websites: listOf(ContactWebsiteSchema),
  relations: listOf(ContactRelationSchema),
  note: nullableText,
  /** Starred: shown first. */
  favorite: z.boolean().default(false),
  avatar: AvatarSchema,
  createdBy: ContactProvenanceSchema,
});

/**
 * A contact's data (its id, owner and dates are the envelope's). A provider still at version 1
 * serves no lists: its `email` and `phone` become them.
 */
export const ContactSchema = z.preprocess((data) => {
  if (typeof data !== 'object' || data === null) return data;
  const contact = data as Record<string, unknown>;
  return {
    ...contact,
    emails:
      contact.emails ??
      (typeof contact.email === 'string' ? [{ address: contact.email, type: 'other' }] : []),
    phones:
      contact.phones ??
      (typeof contact.phone === 'string' ? [{ number: contact.phone, type: 'mobile' }] : []),
  };
}, ContactDataSchema);

export type Contact = z.infer<typeof ContactSchema>;

// Input ----------------------------------------------------------------------------------------

/** Optional free text: trimmed, and empty form values become `null`. */
const optionalText = (maxLength: number) =>
  z
    .string()
    .trim()
    .max(maxLength)
    .nullish()
    .transform((value) => (value ? value : null));

/**
 * Text of version 2: like `optionalText`, but left out (`undefined`) it stays as it is, so a
 * client of version 1 changes a contact without erasing what it doesn't know.
 */
const keptText = (maxLength: number) =>
  z
    .string()
    .trim()
    .max(maxLength)
    .nullish()
    .transform((value) => (value === undefined ? undefined : value ? value : null));

const optionalEmail = z
  .string()
  .trim()
  .pipe(z.union([z.literal(''), z.email().max(254)]))
  .nullish()
  .transform((value) => (value ? value : null));

const calendarDate = z
  .union([z.literal(''), PartialDateSchema])
  .nullish()
  .transform((value) => (value ? value : null));

/** A custom type's words, trimmed; dropped for the other types. */
const customLabel = <Value extends { type: string; label: string | null }>(
  value: Value,
): Value => ({
  ...value,
  label: value.type === 'custom' ? value.label : null,
});

/** A list of version 2: left out, it stays as it is. */
const keptList = <Item extends z.ZodType>(item: Item) =>
  z.array(item).max(CONTACT_LIST_MAX).optional();

const label = optionalText(60);

export const ContactEmailInputSchema = z
  .object({
    address: z.string().trim().pipe(z.email().max(254)),
    type: z.enum(CONTACT_EMAIL_TYPES),
    label,
  })
  .transform(customLabel);
export const ContactPhoneInputSchema = z
  .object({ number: z.string().trim().min(1).max(40), type: z.enum(CONTACT_PHONE_TYPES), label })
  .transform(customLabel);
export const ContactAddressInputSchema = z
  .object({
    street: optionalText(200),
    poBox: optionalText(40),
    neighborhood: optionalText(100),
    city: optionalText(100),
    region: optionalText(100),
    postalCode: optionalText(20),
    country: optionalText(100),
    type: z.enum(CONTACT_ADDRESS_TYPES),
    label,
  })
  .transform(customLabel);
export const ContactWebsiteInputSchema = z
  .object({ url: z.string().trim().min(1).max(500), type: z.enum(CONTACT_WEBSITE_TYPES), label })
  .transform(customLabel);
export const ContactDateInputSchema = z
  .object({ date: PartialDateSchema, type: z.enum(CONTACT_DATE_TYPES), label })
  .transform(customLabel);
export const ContactRelationInputSchema = z
  .object({ name: z.string().trim().min(1).max(200), type: z.enum(CONTACT_RELATION_TYPES), label })
  .transform(customLabel);

/**
 * Creating or changing a contact, at any provider (the body of `create` and `update`). An update
 * replaces what it holds; what version 2 added is kept when left out. `emails` and `phones`
 * win over `email` and `phone`, which a client of version 1 sends: they then change the first.
 */
export const ContactInputSchema = z.object({
  prefix: keptText(40),
  firstName: z.string().trim().min(1).max(100),
  middleName: keptText(100),
  lastName: z.string().trim().max(100).default(''),
  suffix: keptText(40),
  nickname: keptText(100),
  phoneticFirstName: keptText(100),
  phoneticMiddleName: keptText(100),
  phoneticLastName: keptText(100),
  email: optionalEmail,
  emails: keptList(ContactEmailInputSchema),
  phone: optionalText(40),
  phones: keptList(ContactPhoneInputSchema),
  addresses: keptList(ContactAddressInputSchema),
  company: optionalText(120),
  department: keptText(120),
  jobTitle: keptText(120),
  /** A date (`YYYY-MM-DD`, or `--MM-DD` without a year); empty form values become `null`. */
  birthday: calendarDate,
  dates: keptList(ContactDateInputSchema),
  websites: keptList(ContactWebsiteInputSchema),
  relations: keptList(ContactRelationInputSchema),
  note: keptText(5000),
  favorite: z.boolean().optional(),
});

/** What a client sends, before parsing. */
export type ContactInput = z.input<typeof ContactInputSchema>;
/** What a client sent, parsed: `undefined` keeps what is stored. */
export type ParsedContactInput = z.output<typeof ContactInputSchema>;

/** Everything a provider stores of a contact: its data, but its picture and provenance. */
export type ContactFields = Omit<Contact, 'avatar' | 'createdBy'>;

const EMPTY_FIELDS: ContactFields = {
  prefix: null,
  firstName: '',
  middleName: null,
  lastName: '',
  suffix: null,
  nickname: null,
  phoneticFirstName: null,
  phoneticMiddleName: null,
  phoneticLastName: null,
  email: null,
  emails: [],
  phone: null,
  phones: [],
  addresses: [],
  company: null,
  department: null,
  jobTitle: null,
  birthday: null,
  dates: [],
  websites: [],
  relations: [],
  note: null,
  favorite: false,
};

/** `first` in place of the first of `list` (removing it when `null`). */
function withFirst<Item>(list: readonly Item[], first: Item | null): Item[] {
  if (first === null) return list.slice(1);
  return [first, ...list.slice(1)];
}

/**
 * The fields to store from what a client sent: over `previous` (the contact as stored, on an
 * update), what the input leaves out stays; `email` and `phone` follow the lists.
 */
export function contactFieldsOf(
  input: ParsedContactInput,
  previous?: ContactFields,
): ContactFields {
  const base = previous ?? EMPTY_FIELDS;
  const kept = Object.fromEntries(
    Object.entries(input).filter(([, value]) => value !== undefined),
  ) as Partial<ContactFields>;
  const emails =
    input.emails ??
    (input.email === base.email
      ? base.emails
      : withFirst(
          base.emails,
          input.email === null
            ? null
            : {
                address: input.email,
                type: base.emails[0]?.type ?? 'other',
                label: base.emails[0]?.label ?? null,
              },
        ));
  const phones =
    input.phones ??
    (input.phone === base.phone
      ? base.phones
      : withFirst(
          base.phones,
          input.phone === null
            ? null
            : {
                number: input.phone,
                type: base.phones[0]?.type ?? 'mobile',
                label: base.phones[0]?.label ?? null,
              },
        ));
  return {
    ...base,
    ...kept,
    emails,
    email: emails[0]?.address ?? null,
    phones,
    phone: phones[0]?.number ?? null,
  };
}

/** A contact's fields, as the input that recreates it elsewhere (moving it to another provider). */
export function contactInputOf(contact: Contact): ContactInput {
  const { avatar: _avatar, createdBy: _createdBy, ...fields } = contact;
  return fields;
}

/** `search`: matches the names, nickname, emails or company, case-insensitively. */
export const ContactListParamsSchema = z.object({
  search: z.string().trim().max(100).optional(),
});

export type ContactListParams = z.input<typeof ContactListParamsSchema>;

/** The contact's own operations, and what they take and answer. */
export const CONTACT_OPERATIONS = {
  /** PUT multipart (`file`: an accepted image): the photo becomes the avatar → 204. */
  photo: 'photo',
  /** POST `AvatarRegeneration`: the generated face of that seed, any photo deleted → 204. */
  avatar: 'avatar',
} as const;

export const contactType = defineEntityType({
  id: CONTACT_TYPE_ID,
  version: 2,
  parent: null,
  titleFields: ['firstName', 'lastName'],
  data: ContactSchema,
  permissions: { read: null, write: 'read', share: 'read' },
  operations: {
    list: 'read',
    read: 'read',
    create: 'write',
    update: 'write',
    delete: 'write',
    [CONTACT_OPERATIONS.photo]: 'write',
    [CONTACT_OPERATIONS.avatar]: 'write',
  },
  messages: {
    en: {
      name: 'Contact',
      plural: 'Contacts',
      permissions: {
        read: { label: 'View contacts', description: 'See contacts and their details.' },
        write: {
          label: 'Edit contacts',
          description: 'Create, change and delete contacts, and their pictures.',
        },
        share: { label: 'Share contacts', description: 'Share contacts with other people.' },
      },
      operations: {
        list: 'List contacts',
        read: 'View a contact',
        create: 'Create contacts',
        update: 'Edit contacts',
        delete: 'Delete contacts',
        photo: 'Upload a photo',
        avatar: 'Change the face',
      },
    },
    fr: {
      name: 'Contact',
      plural: 'Contacts',
      permissions: {
        read: { label: 'Voir les contacts', description: 'Voir les contacts et leurs détails.' },
        write: {
          label: 'Modifier les contacts',
          description: 'Créer, modifier et supprimer des contacts, et leurs images.',
        },
        share: {
          label: 'Partager les contacts',
          description: "Partager des contacts avec d'autres personnes.",
        },
      },
      operations: {
        list: 'Lister les contacts',
        read: 'Voir un contact',
        create: 'Créer des contacts',
        update: 'Modifier des contacts',
        delete: 'Supprimer des contacts',
        photo: 'Envoyer une photo',
        avatar: 'Changer le visage',
      },
    },
  },
});
