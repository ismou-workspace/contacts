import { useAppSession, useDirectoryAccounts } from '@ismou-workspace/app-react';
import type { ProviderSummary } from '@ismou-workspace/contracts';
import { capitalize } from '@ismou-workspace/translations';
import { useLocale } from '@ismou-workspace/translations/react';
import { IconButton, OriginRows } from '@ismou-workspace/ui';
import {
  CloudIcon,
  EyeIcon,
  HouseSimpleIcon,
  PencilSimpleIcon,
  UsersIcon,
} from '@phosphor-icons/react';
import { useMessages } from '../../translations';
import type { ContactEntity } from '../contacts/contact-entity';
import type { ContactAbilities } from '../contacts/use-contact-abilities';
import { useContactsDialogs } from '../shell/contacts-dialogs';

const UNITS = [
  ['year', 365],
  ['month', 30],
  ['day', 1],
] as const;

/** "3 months ago", "today". */
function ago(date: string, locale: string): string {
  const days = Math.round((Date.parse(date) - Date.now()) / 86_400_000);
  const [unit, size] = UNITS.find(([, size]) => Math.abs(days) >= size) ?? UNITS[2];
  return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(
    Math.round(days / size),
    unit,
  );
}

/** Where a contact is kept, and what the reader may do with it. */
export function Origin({
  contact,
  provider,
  abilities,
}: {
  contact: ContactEntity;
  provider: ProviderSummary | undefined;
  abilities: ContactAbilities;
}) {
  const t = useMessages();
  const locale = useLocale();
  const { account } = useAppSession();
  const dialogs = useContactsDialogs();
  const words = t.person.origin;
  const { createdBy } = contact.data;
  const others = useDirectoryAccounts([contact.ownerId, createdBy.accountId]);
  const external = provider?.external === true;
  const owner = others.get(contact.ownerId);
  // The owner of a shared contact is named already.
  const creator = [account.id, contact.ownerId].includes(createdBy.accountId)
    ? undefined
    : others.get(createdBy.accountId);
  const app = ['contacts', contact.providerId].includes(createdBy.appId)
    ? undefined
    : capitalize(createdBy.appId, locale);
  const where = [
    external ? provider.name : words.home,
    abilities.received && owner && words.sharedBy(owner.name),
    creator ? words.createdBy(creator.name) : app && words.createdBy(app),
    contact.createdAt && words.added(ago(contact.createdAt, locale)),
    contact.updatedAt &&
      contact.updatedAt !== contact.createdAt &&
      words.edited(ago(contact.updatedAt, locale)),
  ]
    .filter(Boolean)
    .join(', ');
  const access = !abilities.edit
    ? abilities.received
      ? words.view
      : words.readOnly
    : abilities.share && !abilities.received
      ? words.editShare
      : words.edit;
  return (
    <OriginRows
      where={where}
      whereIcon={external ? CloudIcon : HouseSimpleIcon}
      {...(external &&
        contact.url && {
          place: provider.name,
          onOpen: () => window.open(contact.url ?? '', '_blank', 'noopener'),
        })}
      accessIcon={abilities.edit ? PencilSimpleIcon : EyeIcon}
      access={
        abilities.received ? (
          <span className="flex items-center justify-between gap-2">
            {access}
            <IconButton
              icon={UsersIcon}
              label={t.actions.access}
              onClick={() => dialogs.share(contact)}
            />
          </span>
        ) : (
          access
        )
      }
    />
  );
}
