import { entityKey, sourceOf, useGivenShares } from '@ismou-workspace/app-react';
import { CONTACT_TYPE_ID, findDuplicates } from '@ismou-workspace/contacts-contracts';
import { Avatar, Button, Dialog, List } from '@ismou-workspace/ui';
import { useState } from 'react';
import { useMessages } from '../../translations';
import { contactDisplayName } from '../contacts/contact-display-name';
import type { ContactEntity } from '../contacts/contact-entity';
import { useContactAbilities } from '../contacts/use-contact-abilities';
import { providerOf, useContacts } from '../contacts/use-contacts';
import { survivorOf } from './merge';
import { useMerge } from './use-merge';

const faceOf = ({ data: { avatar } }: ContactEntity) =>
  avatar.kind === 'file' ? { photo: avatar.url } : { seed: avatar.seed };

/** The pairs that look alike, merged one at a time. */
export function DuplicatesDialog({ onClose }: { onClose: () => void }) {
  const t = useMessages();
  const { contacts, providers, sources } = useContacts();
  const abilitiesOf = useContactAbilities();
  const shares = useGivenShares(CONTACT_TYPE_ID);
  const merge = useMerge();
  const [busy, setBusy] = useState<string>();
  const byKey = new Map(contacts.map((contact) => [entityKey(contact), contact]));
  const pairs = findDuplicates(
    contacts.map((contact) => ({ key: entityKey(contact), contact: contact.data })),
  ).flatMap(({ first, second, reason }) => {
    const a = byKey.get(first);
    const b = byKey.get(second);
    if (!a || !b) return [];
    const kept = survivorOf(
      [a, b],
      (contact) => abilitiesOf(contact, providerOf(providers, contact)),
      sources,
    );
    return kept ? [{ ...kept, reason, key: `${first} ${second}` }] : [];
  });
  const placeOf = (contact: ContactEntity) => sourceOf(contact, sources)?.name ?? '';

  return (
    <Dialog
      open
      wide
      onClose={onClose}
      title={t.duplicates.title}
      actions={<Button onClick={onClose}>{t.common.close}</Button>}
    >
      {pairs.length === 0 ? (
        <p>{t.duplicates.none}</p>
      ) : (
        <>
          <p>{t.duplicates.text}</p>
          <List>
            {pairs.map(({ survivor, other, reason, key }) => (
              <li
                key={key}
                className="flex flex-wrap items-center justify-end gap-3 rounded-inner p-2"
              >
                <span className="flex shrink-0">
                  <Avatar name={survivor.data.fullName} size={44} {...faceOf(survivor)} />
                  <Avatar name={other.data.fullName} size={44} {...faceOf(other)} />
                </span>
                <span className="min-w-40 flex-1">
                  <b className="wrap-anywhere block font-medium">
                    {t.duplicates.pair(
                      contactDisplayName(survivor.data),
                      contactDisplayName(other.data),
                    )}
                  </b>
                  <small className="block text-grey text-small">
                    {survivor.providerId !== other.providerId
                      ? t.duplicates.sources(placeOf(survivor), placeOf(other))
                      : reason === 'phone'
                        ? t.duplicates.phone
                        : t.duplicates.email}
                  </small>
                  {shares.has(entityKey(other)) && (
                    <small className="block text-coral-ink text-small">
                      {t.duplicates.shared(contactDisplayName(other.data))}
                    </small>
                  )}
                </span>
                <Button
                  busy={busy === key}
                  onClick={async () => {
                    setBusy(key);
                    await merge(survivor, other);
                    setBusy(undefined);
                  }}
                >
                  {t.duplicates.merge}
                </Button>
              </li>
            ))}
          </List>
        </>
      )}
    </Dialog>
  );
}
