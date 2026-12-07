import { useAppSession } from '@ismou-workspace/app-react';
import { contactType } from '@ismou-workspace/contacts-contracts';
import { type ProviderSummary, shareLevelOf } from '@ismou-workspace/contracts';
import {
  AppLogo,
  Button,
  Caption,
  EmptyState,
  EntityHeader,
  EntityMenu,
  EntityMenuButton,
  ErrorAlert,
  FormGrid,
  Inline,
  InlineIdentity,
  Skeleton,
  Stack,
  TextLink,
} from '@ismou-workspace/ui';
import { useTranslator } from '@ismou-workspace/web-kit';
import {
  ArrowLeftIcon,
  AtIcon,
  BuildingsIcon,
  CakeIcon,
  CalendarBlankIcon,
  CaretDownIcon,
  CaretUpIcon,
  EnvelopeSimpleIcon,
  GlobeSimpleIcon,
  MapPinIcon,
  NoteIcon,
  PhoneIcon,
  StarIcon,
  UserIcon,
  UsersThreeIcon,
  XIcon,
} from '@phosphor-icons/react';
import type * as React from 'react';
import { useId, useRef, useState } from 'react';
import { Link, type To } from 'react-router';
import { useMessages } from '../../translations';
import { ContactLabelTags } from '../labels/contact-label-tags';
import { ContactLabelsPicker } from '../labels/contact-labels-picker';
import { labelsOf, useLabels } from '../labels/use-labels';
import { ContactAddresses } from './contact-addresses';
import { ContactAvatarEditor } from './contact-avatar-editor';
import { contactDisplayName, contactFullName } from './contact-display-name';
import type { ContactEntity, ContactRef } from './contact-entity';
import { ContactField } from './contact-field';
import type { ContactTextField } from './contact-form-values';
import { ContactProvenance } from './contact-provenance';
import { ContactValueList } from './contact-value-list';
import { useCanChangePicture, useContactAbility } from './use-contact-abilities';
import { useContactActions } from './use-contact-actions';
import { useContactLocation } from './use-contact-location';
import { useContact } from './use-contacts';
import { useSaveContact } from './use-save-contact';

/** The parts of a name few contacts have: shown once known, or on request. */
const MORE_NAMES = [
  'prefix',
  'middleName',
  'suffix',
  'nickname',
  'phoneticFirstName',
  'phoneticMiddleName',
  'phoneticLastName',
] as const satisfies readonly ContactTextField[];

interface FavoriteButtonProps {
  getContact: () => ContactEntity;
  canWrite: boolean;
}

/** Stars the contact (favorites come first in the list), or unstars it. */
function FavoriteButton({ getContact, canWrite }: FavoriteButtonProps) {
  const t = useMessages().contacts;
  const save = useSaveContact(getContact);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const favorite = getContact().data.favorite;
  if (!canWrite && !favorite) return null;

  async function toggle() {
    setPending(true);
    try {
      await save('favorite', (input) => ({ ...input, favorite: !favorite }));
      setError(null);
    } catch (cause) {
      setError(cause as Error);
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        aria-pressed={favorite}
        disabled={!canWrite}
        loading={pending}
        onClick={() => void toggle()}
      >
        <StarIcon weight={favorite ? 'fill' : 'regular'} />
        {favorite ? t.favorite.remove : t.favorite.add}
      </Button>
      <ErrorAlert title={t.validation.favorite} error={error} />
    </>
  );
}

interface PanelBarProps {
  listTo: To;
  children?: React.ReactNode;
}

/** Close on the left (a back arrow on small screens, where the list is hidden), actions right. */
function PanelBar({ listTo, children }: PanelBarProps) {
  const t = useMessages();
  return (
    <div className="flex h-14 shrink-0 items-center justify-between gap-2 px-4">
      <Button
        asChild
        variant="ghost"
        size="icon-sm"
        className="text-muted-foreground"
        title={t.common.close}
      >
        <Link to={listTo} aria-label={t.contacts.detail.closeContact}>
          <ArrowLeftIcon className="md:hidden" />
          <XIcon className="hidden md:block" />
        </Link>
      </Button>
      {children}
    </div>
  );
}

interface ContactWhereaboutsProps {
  contact: ContactEntity;
  provider: ProviderSummary | undefined;
}

/** Where the contact lives ("Saved in Google", with a link there) and whose it is. */
function ContactWhereabouts({ contact, provider }: ContactWhereaboutsProps) {
  const t = useMessages().contacts;
  const { account, appId } = useAppSession();
  const translator = useTranslator();
  const elsewhere = provider !== undefined && provider.id !== appId;
  const shared = contact.ownerId !== account.id;
  if (!elsewhere && !shared) return null;
  return (
    <Inline wrap gap="sm">
      {elsewhere && (
        <Caption>
          <InlineIdentity
            media={<AppLogo src={provider.iconUrl} name={provider.name} size="inline" />}
          >
            {t.detail.savedIn(provider.name)}
          </InlineIdentity>
        </Caption>
      )}
      {elsewhere && contact.url && (
        <Caption>
          <TextLink href={contact.url} external>
            {t.menu.openIn(provider.name)}
          </TextLink>
        </Caption>
      )}
      {shared && (
        <Caption>
          {t.detail.sharedWithYou(
            translator.shareLevelLabel(shareLevelOf(contactType, contact.access.permissions)),
          )}
        </Caption>
      )}
    </Inline>
  );
}

interface ContactCardProps {
  contact: ContactEntity;
  provider: ProviderSummary | undefined;
  titleId: string;
  /** Why moving it to another provider failed. */
  moveError: Error | null;
}

function ContactCard({ contact, provider, titleId, moveError }: ContactCardProps) {
  const messages = useMessages();
  const t = messages.contacts;
  const can = useContactAbility();
  const canChangePicture = useCanChangePicture();
  const labels = labelsOf(useLabels().data?.labels, contact);
  // Every field below updates the contact at its provider.
  const canWrite = can(contact, provider, 'update');
  // Fields save the latest contact, even if a sibling field committed a moment ago.
  const latest = useRef(contact);
  latest.current = contact;
  const getContact = () => latest.current;
  const { email, phone } = contact.data;
  const [allNames, setAllNames] = useState(false);
  const field = (
    name: ContactTextField,
    icon: React.ReactNode,
    options: { wide?: boolean; type?: 'date'; multiline?: boolean } = {},
  ) => (
    <ContactField
      key={name}
      getContact={getContact}
      name={name}
      label={t.fields[name].label}
      icon={icon}
      placeholder={t.fields[name].placeholder}
      type={options.type}
      multiline={options.multiline}
      canWrite={canWrite}
      className={options.wide ? 'sm:col-span-2' : undefined}
    />
  );
  const moreNames = MORE_NAMES.filter((name) => allNames || contact.data[name] !== null);

  return (
    <Stack gap="xl" className="mx-auto w-full max-w-xl px-(--frame-gutter) pt-2 pb-16">
      <ErrorAlert title={t.move.failed} error={moveError} />
      <Stack align="start">
        <EntityHeader
          titleId={titleId}
          media={
            <ContactAvatarEditor
              contact={contact}
              canChange={canChangePicture(contact, provider)}
            />
          }
          title={contactFullName(contact.data)}
        >
          <ContactWhereabouts contact={contact} provider={provider} />
        </EntityHeader>
        <Inline wrap>
          {email && (
            <Button asChild variant="outline" size="sm">
              <a href={`mailto:${email}`}>
                <EnvelopeSimpleIcon />
                {t.detail.email}
              </a>
            </Button>
          )}
          {phone && (
            <Button asChild variant="outline" size="sm">
              <a href={`tel:${phone.replace(/\s+/g, '')}`}>
                <PhoneIcon />
                {t.detail.call}
              </a>
            </Button>
          )}
          <ContactLabelsPicker contact={contact} />
          <FavoriteButton getContact={getContact} canWrite={canWrite} />
        </Inline>
        <ContactLabelTags labels={labels} label={messages.labels.section} />
      </Stack>

      <FormGrid>
        {field('firstName', <UserIcon />)}
        {field('lastName', null)}
        {moreNames.map((name) => field(name, null))}
        {canWrite && (
          <Inline className="sm:col-span-2">
            {/* Lines the button up with the fields, under their icon. */}
            <span aria-hidden className="size-4 shrink-0" />
            <Button variant="ghost" size="sm" onClick={() => setAllNames((shown) => !shown)}>
              {allNames ? <CaretUpIcon /> : <CaretDownIcon />}
              {allNames ? t.fields.fewerNames : t.fields.moreNames}
            </Button>
          </Inline>
        )}
      </FormGrid>
      <ContactValueList
        getContact={getContact}
        name="emails"
        icon={<AtIcon />}
        canWrite={canWrite}
      />
      <ContactValueList
        getContact={getContact}
        name="phones"
        icon={<PhoneIcon />}
        canWrite={canWrite}
      />
      <ContactAddresses getContact={getContact} icon={<MapPinIcon />} canWrite={canWrite} />
      <FormGrid>
        {field('company', <BuildingsIcon />, { wide: true })}
        {field('jobTitle', null)}
        {field('department', null)}
        {field('birthday', <CakeIcon />, { wide: true, type: 'date' })}
      </FormGrid>
      <ContactValueList
        getContact={getContact}
        name="dates"
        icon={<CalendarBlankIcon />}
        canWrite={canWrite}
      />
      <ContactValueList
        getContact={getContact}
        name="websites"
        icon={<GlobeSimpleIcon />}
        canWrite={canWrite}
      />
      <ContactValueList
        getContact={getContact}
        name="relations"
        icon={<UsersThreeIcon />}
        canWrite={canWrite}
      />
      {(canWrite || contact.data.note) && field('note', <NoteIcon />, { multiline: true })}

      <ContactProvenance contact={contact} />
    </Stack>
  );
}

function ContactDetailSkeleton() {
  return (
    <Stack aria-busy className="mx-auto w-full max-w-xl px-(--frame-gutter) pt-2">
      <Inline gap="lg">
        <Skeleton className="size-22 rounded-full" />
        <Stack gap="sm" className="flex-1">
          <Skeleton className="h-8 w-1/2" />
          <Skeleton className="h-8 w-40 rounded-md" />
        </Stack>
      </Inline>
    </Stack>
  );
}

export interface ContactDetailProps {
  contactRef: ContactRef;
}

/** The right-hand panel: the open contact, of any provider, edited in place where it allows. */
export function ContactDetail({ contactRef }: ContactDetailProps) {
  const t = useMessages();
  const { contact, provider, isPending, error } = useContact(contactRef);
  const { listTo } = useContactLocation();
  const contactActions = useContactActions();
  const titleId = useId();

  function renderBody() {
    // A failed background refresh keeps showing the contact already loaded.
    if (error && !contact) {
      return (
        <div className="mx-auto w-full max-w-xl px-(--frame-gutter)">
          <ErrorAlert title={t.contacts.detail.loadFailed} error={error} />
        </div>
      );
    }
    if (isPending) return <ContactDetailSkeleton />;
    if (!contact) {
      return (
        <EmptyState
          variant="plain"
          title={<span id={titleId}>{t.contacts.detail.goneTitle}</span>}
          description={t.contacts.detail.goneDescription}
          action={
            <Button asChild variant="outline" size="sm">
              <Link to={listTo}>{t.layout.backToContacts}</Link>
            </Button>
          }
        />
      );
    }
    return (
      <ContactCard
        contact={contact}
        provider={provider}
        titleId={titleId}
        moveError={contactActions.moveError}
      />
    );
  }

  const name = contact && contactDisplayName(contact.data);
  return (
    <section aria-labelledby={titleId} className="flex h-full min-h-0 flex-col">
      <PanelBar listTo={listTo}>
        {contact && name && (
          <EntityMenu
            label={t.contacts.list.actionsFor(name)}
            actions={contactActions.actionsFor(contact, { inDetail: true })}
          >
            <span>
              <EntityMenuButton />
            </span>
          </EntityMenu>
        )}
      </PanelBar>
      <div className="min-h-0 flex-1 overflow-y-auto pb-(--frame-clearance)">{renderBody()}</div>
      {contactActions.dialogs}
    </section>
  );
}
