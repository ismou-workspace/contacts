import { type VcardContact, vcardOf } from '@ismou-workspace/contacts-contracts/files';
import { useCallback } from 'react';
import { useMessages } from '../../translations';
import { contactDisplayName } from './contact-display-name';
import type { ContactEntity } from './contact-entity';
import { useFailure } from './use-contact-operations';

/** Past this many contacts, a file holds no photo: it would be too heavy to send. */
const PHOTOS_UP_TO = 50;

async function photoOf({ data }: ContactEntity): Promise<VcardContact['photo']> {
  if (data.avatar.kind !== 'file') return undefined;
  // A photo that can't be read leaves the card without one.
  const response = await fetch(data.avatar.url).catch(() => null);
  if (!response?.ok) return undefined;
  const blob = await response.blob();
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return { type: blob.type, base64: btoa(binary) };
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/vcard;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

/** Writes what the reader sees as `.vcf`, made in the page, every source included. */
export function useExportContacts() {
  const t = useMessages();
  const fail = useFailure();
  return useCallback(
    async (contacts: readonly ContactEntity[]) => {
      try {
        const cards: VcardContact[] = [];
        for (const contact of contacts) {
          const photo = contacts.length <= PHOTOS_UP_TO ? await photoOf(contact) : undefined;
          cards.push({ id: contact.id, contact: contact.data, ...(photo && { photo }) });
        }
        const [first] = contacts;
        const name =
          contacts.length === 1 && first
            ? `${contactDisplayName(first.data).replace(/[/\\:*?"<>|]/g, '-')}.vcf`
            : 'Contacts.vcf';
        download(name, vcardOf(cards));
      } catch (error) {
        fail(error, t.toasts.exportFailed);
      }
    },
    [fail, t],
  );
}
