import {
  CONTACT_LIMITS,
  CONTACT_LIST_MAX,
  type ContactInput,
  ContactInputSchema,
  PartialDateSchema,
} from '../contact.type.ts';

/* What the readers of files share: making what a file says fit a contact. */

export interface ReadContact {
  input: ContactInput;
  photo?: { type: string; bytes: Uint8Array };
}

export interface ReadContacts {
  contacts: ReadContact[];
  skipped: number;
}

type Items<Field extends keyof ContactInput> = NonNullable<ContactInput[Field]>;

/** A contact as a file describes it, before anything is cut. */
export interface Draft {
  prefix?: string;
  firstName?: string;
  middleName?: string;
  lastName?: string;
  suffix?: string;
  /** The whole name, for a file giving no parts. */
  wholeName?: string;
  nickname?: string;
  phoneticFirstName?: string;
  phoneticMiddleName?: string;
  phoneticLastName?: string;
  company?: string;
  department?: string;
  jobTitle?: string;
  birthday?: string | null;
  note?: string;
  emails: Items<'emails'>;
  phones: Items<'phones'>;
  addresses: Items<'addresses'>;
  websites: Items<'websites'>;
  dates: Items<'dates'>;
  relations: Items<'relations'>;
}

export const emptyDraft = (): Draft => ({
  emails: [],
  phones: [],
  addresses: [],
  websites: [],
  dates: [],
  relations: [],
});

const cut = (value: string | null | undefined, length: number) =>
  (value ?? '').trim().slice(0, length).trim();

const cutOrNull = (value: string | null | undefined, length: number) => cut(value, length) || null;

/** `YYYY-MM-DD` or `--MM-DD` as a contact takes it; `null` for a date that doesn't exist. */
export function partialDate(year: string | null, month: string, day: string): string | null {
  const date = `${year ?? '-'}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  return PartialDateSchema.safeParse(date).success ? date : null;
}

const EMAIL_CHECK = ContactInputSchema.shape.emails;

const isEmail = (address: string) =>
  EMAIL_CHECK.safeParse([{ address, type: 'other', label: null }]).success;

/**
 * The input a draft gives: texts cut to their limits, lists to their length, invalid addresses
 * dropped. A contact without a name takes its nickname, company, first address or first phone as
 * first name; `null` without any.
 */
export function inputOf(draft: Draft): ContactInput | null {
  const emails = draft.emails
    .map((email) => ({ ...email, address: email.address.trim() }))
    .filter((email) => isEmail(email.address));
  const phones = draft.phones.flatMap((phone) => {
    const number = cut(phone.number, CONTACT_LIMITS.phone);
    return number ? [{ ...phone, number }] : [];
  });
  let firstName = cut(draft.firstName, CONTACT_LIMITS.firstName);
  const lastName = cut(draft.lastName, CONTACT_LIMITS.lastName);
  if (!firstName && !lastName) firstName = cut(draft.wholeName, CONTACT_LIMITS.firstName);
  // A contact with a last name only is shown by it: the first name is required.
  firstName ||= cut(
    lastName || draft.nickname || draft.company || emails[0]?.address || phones[0]?.number,
    CONTACT_LIMITS.firstName,
  );
  if (!firstName) return null;
  const list = <Item extends { label?: string | null | undefined }>(items: readonly Item[]) =>
    items
      .slice(0, CONTACT_LIST_MAX)
      .map((item) => ({ ...item, label: cutOrNull(item.label, CONTACT_LIMITS.label) }));
  const input: ContactInput = {
    prefix: cutOrNull(draft.prefix, CONTACT_LIMITS.prefix),
    firstName,
    middleName: cutOrNull(draft.middleName, CONTACT_LIMITS.middleName),
    lastName: firstName === lastName && !cut(draft.firstName, 1) ? '' : lastName,
    suffix: cutOrNull(draft.suffix, CONTACT_LIMITS.suffix),
    nickname: cutOrNull(draft.nickname, CONTACT_LIMITS.nickname),
    phoneticFirstName: cutOrNull(draft.phoneticFirstName, CONTACT_LIMITS.phoneticName),
    phoneticMiddleName: cutOrNull(draft.phoneticMiddleName, CONTACT_LIMITS.phoneticName),
    phoneticLastName: cutOrNull(draft.phoneticLastName, CONTACT_LIMITS.phoneticName),
    company: cutOrNull(draft.company, CONTACT_LIMITS.company),
    department: cutOrNull(draft.department, CONTACT_LIMITS.department),
    jobTitle: cutOrNull(draft.jobTitle, CONTACT_LIMITS.jobTitle),
    birthday: draft.birthday ?? null,
    note: cutOrNull(draft.note, CONTACT_LIMITS.note),
    emails: list(emails),
    phones: list(phones),
    addresses: list(
      draft.addresses.map((address) => ({
        ...address,
        street: cutOrNull(address.street, CONTACT_LIMITS.street),
        poBox: cutOrNull(address.poBox, CONTACT_LIMITS.poBox),
        neighborhood: cutOrNull(address.neighborhood, CONTACT_LIMITS.neighborhood),
        city: cutOrNull(address.city, CONTACT_LIMITS.city),
        region: cutOrNull(address.region, CONTACT_LIMITS.region),
        postalCode: cutOrNull(address.postalCode, CONTACT_LIMITS.postalCode),
        country: cutOrNull(address.country, CONTACT_LIMITS.country),
      })),
    ),
    websites: list(
      draft.websites.flatMap((website) => {
        const url = cut(website.url, CONTACT_LIMITS.url);
        return url ? [{ ...website, url }] : [];
      }),
    ),
    dates: list(draft.dates),
    relations: list(
      draft.relations.flatMap((relation) => {
        const name = cut(relation.name, CONTACT_LIMITS.relationName);
        return name ? [{ ...relation, name }] : [];
      }),
    ),
  };
  return ContactInputSchema.safeParse(input).success ? input : null;
}

/** Whether an address says anything but its kind. */
export const hasAddress = (address: Items<'addresses'>[number]) =>
  [
    address.street,
    address.poBox,
    address.neighborhood,
    address.city,
    address.region,
    address.postalCode,
    address.country,
  ].some((part) => part?.trim());
