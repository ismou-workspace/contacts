import type { CoreStorageClient } from '@ismou-workspace/app-server';
import { vcardOf } from '@ismou-workspace/contacts-contracts/files';
import type { ExportFile } from '@ismou-workspace/server-kit';
import type { ContactRecord } from '../contacts/contact.repository';
import type { ContactService } from '../contacts/contact.service';
import type { LabelService } from '../labels/label.service';

export interface ContactsExportOptions {
  /** The contacts app's manifest id: labels hold its contacts under it. */
  appId: string;
  contacts: Pick<ContactService, 'list'>;
  labels: Pick<LabelService, 'list'>;
  storage: Pick<CoreStorageClient, 'read'>;
}

const encoder = new TextEncoder();

/**
 * An account's contacts in standard formats: its own only, those of other providers and those
 * shared with it staying with whoever keeps them.
 */
export function createContactsExport({ appId, contacts, labels, storage }: ContactsExportOptions) {
  /** The photo as the file holds it; a generated face has none, nor a photo that is gone. */
  async function photoOf({ data }: ContactRecord) {
    if (data.avatar.kind !== 'file') return undefined;
    const response = await storage.read(data.avatar.fileId);
    if (response.status === 404) return undefined;
    if (!response.ok) throw new Error(`The storage answered ${response.status} for a photo.`);
    const bytes = Buffer.from(await response.arrayBuffer());
    return { type: 'image/webp', base64: bytes.toString('base64') };
  }

  /** The cards one after the other, a photo in memory at a time. */
  async function* cards(records: readonly ContactRecord[]): AsyncGenerator<Uint8Array> {
    for (const record of records) {
      const photo = await photoOf(record);
      yield encoder.encode(vcardOf([{ id: record.id, contact: record.data, photo }]));
    }
  }

  /** `contacts.vcf`: its size is asked before its content, so the cards are written twice. */
  async function vcardFile(records: readonly ContactRecord[]): Promise<ExportFile> {
    let size = 0;
    for await (const card of cards(records)) size += card.length;
    const modifiedAt = records.reduce(
      (latest, { updatedAt }) => Math.max(latest, Date.parse(updatedAt)),
      0,
    );
    return {
      path: 'contacts.vcf',
      modifiedAt: new Date(modifiedAt || Date.now()),
      size,
      content: cards(records),
    };
  }

  /** `labels.json`: vCard programs don't agree on groups. */
  function labelsFile(accountId: string, records: readonly ContactRecord[]): ExportFile {
    const names = new Map(records.map(({ id, data }) => [id, data.fullName]));
    const content = encoder.encode(
      JSON.stringify(
        labels.list(accountId).map(({ name, members }) => ({
          name,
          contacts: members.flatMap((member) => {
            const known = member.providerId === appId && member.ownerId === accountId;
            const fullName = known ? names.get(member.contactId) : undefined;
            return fullName === undefined ? [] : [fullName];
          }),
        })),
        null,
        2,
      ),
    );
    return { path: 'labels.json', modifiedAt: new Date(), size: content.length, content };
  }

  return {
    async *files(accountId: string): AsyncGenerator<ExportFile> {
      const records = contacts.list(accountId);
      yield await vcardFile(records);
      yield labelsFile(accountId, records);
    },

    /** The same `.vcf`, to download. */
    download(accountId: string): Response {
      return new Response(ReadableStream.from(cards(contacts.list(accountId))), {
        headers: {
          'content-type': 'text/vcard; charset=utf-8',
          'content-disposition': 'attachment; filename="Contacts.vcf"',
          'cache-control': 'no-store',
        },
      });
    },
  };
}

export type ContactsExport = ReturnType<typeof createContactsExport>;
