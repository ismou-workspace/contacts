import { AvatarSchema, defineEntityType } from '@ismou-workspace/contracts';
import { z } from 'zod';

/*
 * `contacts.contact`: a person, whoever provides it (the contacts app, a Google bridge). Every
 * provider serves these fields; pictures, the favourite, the trash (`CONTACT_OPERATIONS`) are
 * operations a provider may leave out. It holds what a phone's address book holds: every part of
 * the name, several emails, phones, addresses, websites, dates and relations, each with its type.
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
export const CONTACT_ADDRESS_TYPES = ['home', 'work', 'holiday', 'other', 'custom'] as const;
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
export const CONTACT_DATE_TYPES = ['anniversary', 'nameDay', 'other', 'custom'] as const;
export const CONTACT_RELATION_TYPES = [
  'friend',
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
  'colleague',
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

/** The most characters of each text, for whoever fills a contact from elsewhere. */
export const CONTACT_LIMITS = {
  prefix: 40,
  firstName: 100,
  middleName: 100,
  lastName: 100,
  suffix: 40,
  nickname: 100,
  phoneticName: 100,
  email: 254,
  phone: 40,
  street: 200,
  poBox: 40,
  neighborhood: 100,
  city: 100,
  region: 100,
  postalCode: 20,
  country: 100,
  url: 500,
  relationName: 200,
  company: 120,
  department: 120,
  jobTitle: 120,
  note: 5000,
  label: 60,
} as const;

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

/** A contact's data (its id, owner and dates are the envelope's). */
export const ContactSchema = z.object({
  prefix: nullableText,
  firstName: z.string(),
  middleName: nullableText,
  lastName: z.string(),
  /** `contactFullName`, written by the provider: what a view and a title show. */
  fullName: z.string(),
  suffix: nullableText,
  nickname: nullableText,
  phoneticFirstName: nullableText,
  phoneticMiddleName: nullableText,
  phoneticLastName: nullableText,
  emails: listOf(ContactEmailSchema),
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
  /** A favourite of the reader: each account's own, on what it can only view too. */
  favorite: z.boolean().default(false),
  avatar: AvatarSchema,
  createdBy: ContactProvenanceSchema,
});

export type Contact = z.infer<typeof ContactSchema>;

/** The first and last names, as one. */
export const contactFullName = ({ firstName, lastName }: { firstName: string; lastName: string }) =>
  `${firstName} ${lastName}`.trim();

// Input ----------------------------------------------------------------------------------------

/** Optional free text: trimmed, and empty form values become `null`. */
const optionalText = (maxLength: number) =>
  z
    .string()
    .trim()
    .max(maxLength)
    .nullish()
    .transform((value) => (value ? value : null));

/** Free text as given, empty becoming `null`. Without a default: see `ContactPatchSchema`. */
const text = (maxLength: number) =>
  z
    .string()
    .trim()
    .max(maxLength)
    .nullable()
    .transform((value) => value || null);

/** A custom type's words, trimmed; dropped for the other types. */
const customLabel = <Value extends { type: string; label: string | null }>(
  value: Value,
): Value => ({
  ...value,
  label: value.type === 'custom' ? value.label : null,
});

const listOfInputs = <Item extends z.ZodType>(item: Item) => z.array(item).max(CONTACT_LIST_MAX);

const label = optionalText(CONTACT_LIMITS.label);

export const ContactEmailInputSchema = z
  .object({
    address: z.string().trim().pipe(z.email().max(CONTACT_LIMITS.email)),
    type: z.enum(CONTACT_EMAIL_TYPES),
    label,
  })
  .transform(customLabel);
export const ContactPhoneInputSchema = z
  .object({
    number: z.string().trim().min(1).max(CONTACT_LIMITS.phone),
    type: z.enum(CONTACT_PHONE_TYPES),
    label,
  })
  .transform(customLabel);
export const ContactAddressInputSchema = z
  .object({
    street: optionalText(CONTACT_LIMITS.street),
    poBox: optionalText(CONTACT_LIMITS.poBox),
    neighborhood: optionalText(CONTACT_LIMITS.neighborhood),
    city: optionalText(CONTACT_LIMITS.city),
    region: optionalText(CONTACT_LIMITS.region),
    postalCode: optionalText(CONTACT_LIMITS.postalCode),
    country: optionalText(CONTACT_LIMITS.country),
    type: z.enum(CONTACT_ADDRESS_TYPES),
    label,
  })
  .transform(customLabel);
export const ContactWebsiteInputSchema = z
  .object({
    url: z.string().trim().min(1).max(CONTACT_LIMITS.url),
    type: z.enum(CONTACT_WEBSITE_TYPES),
    label,
  })
  .transform(customLabel);
export const ContactDateInputSchema = z
  .object({ date: PartialDateSchema, type: z.enum(CONTACT_DATE_TYPES), label })
  .transform(customLabel);
export const ContactRelationInputSchema = z
  .object({
    name: z.string().trim().min(1).max(CONTACT_LIMITS.relationName),
    type: z.enum(CONTACT_RELATION_TYPES),
    label,
  })
  .transform(customLabel);

/** Each field as it is written, without defaults: both inputs are built from it. */
const fields = {
  prefix: text(CONTACT_LIMITS.prefix),
  firstName: z.string().trim().min(1).max(CONTACT_LIMITS.firstName),
  middleName: text(CONTACT_LIMITS.middleName),
  lastName: z.string().trim().max(CONTACT_LIMITS.lastName),
  suffix: text(CONTACT_LIMITS.suffix),
  nickname: text(CONTACT_LIMITS.nickname),
  phoneticFirstName: text(CONTACT_LIMITS.phoneticName),
  phoneticMiddleName: text(CONTACT_LIMITS.phoneticName),
  phoneticLastName: text(CONTACT_LIMITS.phoneticName),
  emails: listOfInputs(ContactEmailInputSchema),
  phones: listOfInputs(ContactPhoneInputSchema),
  addresses: listOfInputs(ContactAddressInputSchema),
  company: text(CONTACT_LIMITS.company),
  department: text(CONTACT_LIMITS.department),
  jobTitle: text(CONTACT_LIMITS.jobTitle),
  /** A date (`YYYY-MM-DD`, or `--MM-DD` without a year); empty form values become `null`. */
  birthday: z
    .union([z.literal(''), PartialDateSchema])
    .nullable()
    .transform((value) => value || null),
  dates: listOfInputs(ContactDateInputSchema),
  websites: listOfInputs(ContactWebsiteInputSchema),
  relations: listOfInputs(ContactRelationInputSchema),
  note: text(CONTACT_LIMITS.note),
};

/**
 * Creating a contact, at any provider (the body of `create`): the whole contact, a field left out
 * being empty. The favourite is no part of it (`star`), nor the picture.
 */
export const ContactInputSchema = z.object({
  ...fields,
  prefix: fields.prefix.default(null),
  middleName: fields.middleName.default(null),
  lastName: fields.lastName.default(''),
  suffix: fields.suffix.default(null),
  nickname: fields.nickname.default(null),
  phoneticFirstName: fields.phoneticFirstName.default(null),
  phoneticMiddleName: fields.phoneticMiddleName.default(null),
  phoneticLastName: fields.phoneticLastName.default(null),
  emails: fields.emails.default([]),
  phones: fields.phones.default([]),
  addresses: fields.addresses.default([]),
  company: fields.company.default(null),
  department: fields.department.default(null),
  jobTitle: fields.jobTitle.default(null),
  birthday: fields.birthday.default(null),
  dates: fields.dates.default([]),
  websites: fields.websites.default([]),
  relations: fields.relations.default([]),
  note: fields.note.default(null),
});

/** What `update` takes: what changed only, a field left out staying as it is. */
export const ContactPatchSchema = z.object(fields).partial();

/** What a client sends, before parsing. */
export type ContactInput = z.input<typeof ContactInputSchema>;
export type ContactPatch = z.input<typeof ContactPatchSchema>;
/** Everything a provider stores of a contact's own: not its picture, provenance or favourite. */
export type ContactFields = z.output<typeof ContactInputSchema>;
export type ContactFieldsPatch = z.output<typeof ContactPatchSchema>;

/** The fields to store for a new contact. */
export const contactFieldsOf = (input: ContactInput): ContactFields =>
  ContactInputSchema.parse(input);

/** A contact's fields, as the input that recreates it elsewhere (moving it to another provider). */
export function contactInputOf(contact: Contact): ContactInput {
  const {
    avatar: _avatar,
    createdBy: _createdBy,
    favorite: _favorite,
    fullName: _fullName,
    ...input
  } = contact;
  return input;
}

// Search ---------------------------------------------------------------------------------------

/** A text as it is searched: lower case, without accents. */
export function searchKey(value: string): string {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
}

/** The words of a search, as `searchKey` compares them. */
export function searchWords(search: string): string[] {
  return searchKey(search).split(/\s+/).filter(Boolean);
}

const PHONE_PUNCTUATION = /[\s.()-]/g;

/** The digits a word looks a phone up with: three at least, a leading 0 aside. */
function phoneDigits(word: string): string | undefined {
  const digits = word.replace(PHONE_PUNCTUATION, '').replace(/^\+/, '');
  return /^\d{3,}$/.test(digits) ? digits.replace(/^0/, '') : undefined;
}

/**
 * How a contact matches a search: `0` when its names hold every word, `1` when the rest of what
 * it says does too (phones by their digits), `undefined` when it does not match. Every word must
 * be found, whatever the case and the accents. Lower ranks first.
 */
export function contactSearchRank(contact: ContactFields, search: string): 0 | 1 | undefined {
  const words = searchWords(search);
  if (words.length === 0) return undefined;
  const names = [contact.firstName, contact.middleName, contact.lastName, contact.nickname].map(
    (value) => searchKey(value ?? ''),
  );
  const inNames = (word: string) => names.some((name) => name.includes(word));
  if (words.every(inNames)) return 0;
  const texts = [
    contact.company,
    contact.department,
    contact.jobTitle,
    contact.note,
    contact.phoneticFirstName,
    contact.phoneticMiddleName,
    contact.phoneticLastName,
    ...contact.emails.flatMap((email) => [email.address, email.label]),
    ...contact.addresses.flatMap((address) => [
      address.street,
      address.poBox,
      address.neighborhood,
      address.city,
      address.region,
      address.postalCode,
      address.country,
      address.label,
    ]),
    ...contact.websites.flatMap((website) => [website.url, website.label]),
    ...contact.relations.flatMap((relation) => [relation.name, relation.label]),
    ...contact.dates.map((date) => date.label),
    ...contact.phones.map((phone) => phone.label),
    ...contact.phones.map((phone) => phone.number),
  ].map((value) => searchKey(value ?? ''));
  const numbers = contact.phones.map((phone) => phone.number.replace(/\D/g, ''));
  const inPhones = (digits: string | undefined) =>
    digits !== undefined && numbers.some((number) => number.includes(digits));
  // `06 12` is one number typed in two words.
  if (/^\+?[\d\s.()-]+$/.test(search.trim()) && inPhones(phoneDigits(search.trim()))) return 1;
  return words.every(
    (word) =>
      inNames(word) || texts.some((value) => value.includes(word)) || inPhones(phoneDigits(word)),
  )
    ? 1
    : undefined;
}

// Lists and operations -------------------------------------------------------------------------

/** The most contacts one list with a `limit` answers. */
export const CONTACT_LIST_LIMIT = 1000;

/**
 * Without `search`, every contact, by first name; with it, the matches (`contactSearchRank`),
 * then by name. `limit` cuts at the end.
 */
export const ContactListParamsSchema = z.object({
  search: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(CONTACT_LIST_LIMIT).optional(),
});

export type ContactListParams = z.input<typeof ContactListParamsSchema>;

/** The contact's own operations, and what they take and answer. */
export const CONTACT_OPERATIONS = {
  /** PUT multipart (`file`: an accepted image): the photo becomes the avatar → 204. */
  photo: 'photo',
  /** POST `AvatarRegeneration`: the generated face of that seed, any photo deleted → 204. */
  avatar: 'avatar',
  /** POST `ContactStar` → 204. The reader's own favourite. */
  star: 'star',
  /** POST → 204. Hidden; `restore` brings it back for 24 hours. */
  trash: 'trash',
  /** POST → 204. */
  restore: 'restore',
} as const;

export const ContactStarSchema = z.object({ favorite: z.boolean() });

export type ContactStar = z.infer<typeof ContactStarSchema>;

// Tools ----------------------------------------------------------------------------------------

/** What `add` takes: what someone says of a new contact. */
export const AddContactSchema = z.object({
  firstName: fields.firstName,
  lastName: fields.lastName.default(''),
  emails: fields.emails.default([]),
  phones: fields.phones.default([]),
  company: optionalText(CONTACT_LIMITS.company),
  jobTitle: optionalText(CONTACT_LIMITS.jobTitle),
  birthday: PartialDateSchema.nullable().default(null),
  note: optionalText(CONTACT_LIMITS.note),
});

/** What `change` takes: what changes only; a list replaces the old one whole. */
export const ChangeContactSchema = ContactPatchSchema;

export const contactType = defineEntityType({
  id: CONTACT_TYPE_ID,
  version: 1,
  parent: null,
  titleFields: ['fullName'],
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
    [CONTACT_OPERATIONS.star]: 'read',
    [CONTACT_OPERATIONS.trash]: 'write',
    [CONTACT_OPERATIONS.restore]: 'write',
  },
  view: {
    shape: 'person',
    name: { field: 'fullName' },
    photo: { field: 'avatar' },
    email: { field: 'emails.0.address' },
    phone: { field: 'phones.0.number' },
  },
  searchable: true,
  lostInMove: [{ field: 'avatar', message: 'lostPhoto' }],
  tools: {
    add: {
      description: 'Add someone to the contacts.',
      input: AddContactSchema,
      permission: 'write',
      target: 'none',
      effect: 'change',
      preview: {
        shape: 'person',
        name: { field: 'firstName' },
        email: { field: 'emails.0.address' },
        phone: { field: 'phones.0.number' },
      },
    },
    change: {
      description: 'Change the details of a contact. Lists replace the old ones whole.',
      input: ChangeContactSchema,
      permission: 'write',
      target: 'entity',
      effect: 'change',
    },
    favorite: {
      description: 'Add a contact to the favourites, or take it out.',
      input: ContactStarSchema,
      permission: 'read',
      target: 'entity',
      effect: 'change',
    },
    remove: {
      description: 'Delete a contact.',
      input: z.object({}),
      permission: 'write',
      target: 'entity',
      effect: 'trash',
    },
    restore: {
      description: 'Put back a contact deleted just before.',
      input: z.object({}),
      permission: 'write',
      target: 'entity',
      effect: 'change',
    },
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
        delete: 'Delete contacts for good',
        photo: 'Upload a photo',
        avatar: 'Change the face',
        star: 'Mark favourites',
        trash: 'Delete contacts',
        restore: 'Put back deleted contacts',
      },
      tools: {
        add: { name: 'Add contacts', done: 'Added “{title}”' },
        change: { name: 'Change contacts', done: 'Changed “{title}”' },
        favorite: { name: 'Mark favourites', done: 'Updated the favourite “{title}”' },
        remove: { name: 'Delete contacts', done: 'Deleted “{title}”' },
        restore: { name: 'Put back contacts', done: 'Put back “{title}”' },
      },
      texts: { lostPhoto: 'Its photo will be lost.' },
      fields: {
        firstName: 'First name',
        lastName: 'Last name',
        emails: 'Emails',
        phones: 'Phones',
        company: 'Company',
        jobTitle: 'Job title',
        birthday: 'Birthday',
        note: 'Notes',
        favorite: 'Favourite',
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
          description: 'Partager des contacts avec d’autres personnes.',
        },
      },
      operations: {
        list: 'Lister les contacts',
        read: 'Voir un contact',
        create: 'Créer des contacts',
        update: 'Modifier des contacts',
        delete: 'Supprimer définitivement des contacts',
        photo: 'Envoyer une photo',
        avatar: 'Changer le visage',
        star: 'Marquer des favoris',
        trash: 'Supprimer des contacts',
        restore: 'Remettre des contacts supprimés',
      },
      tools: {
        add: { name: 'Ajouter des contacts', done: '« {title} » ajouté' },
        change: { name: 'Modifier des contacts', done: '« {title} » modifié' },
        favorite: { name: 'Marquer des favoris', done: 'Favori « {title} » mis à jour' },
        remove: { name: 'Supprimer des contacts', done: '« {title} » supprimé' },
        restore: { name: 'Remettre des contacts', done: '« {title} » remis' },
      },
      texts: { lostPhoto: 'Sa photo sera perdue.' },
      fields: {
        firstName: 'Prénom',
        lastName: 'Nom',
        emails: 'Adresses e-mail',
        phones: 'Téléphones',
        company: 'Entreprise',
        jobTitle: 'Poste',
        birthday: 'Anniversaire',
        note: 'Notes',
        favorite: 'Favori',
      },
    },
  },
});
