import type { Logger } from '@ismou-workspace/server-kit';
import { IMPORT_UNDO_MS } from '../imports/import.service';
import type { PhoneSyncService } from '../phones/phone-sync.service';
import { type ContactService, TRASH_KEPT_MS } from './contact.service';

const PURGE_INTERVAL_MS = 60 * 60 * 1000;

export interface PurgeOptions {
  contacts: Pick<ContactService, 'purgeTrashed' | 'forgetImports'>;
  phones: Pick<PhoneSyncService, 'purge'>;
}

/**
 * Deletes what is kept no longer: contacts trashed over a day ago, which import made those too
 * old to be taken back, and the reports of phones silent for months.
 */
export function createPurge({ contacts, phones }: PurgeOptions) {
  return async (now = new Date()): Promise<void> => {
    await contacts.purgeTrashed(new Date(now.getTime() - TRASH_KEPT_MS));
    contacts.forgetImports(new Date(now.getTime() - IMPORT_UNDO_MS));
    phones.purge(now);
  };
}

/** Purges now, then every hour, without keeping the process alive for it. */
export function startPurging(purge: () => Promise<void>, logger?: Logger): void {
  const run = () =>
    void purge().catch((error) => logger?.error({ err: error }, 'The purge failed'));
  run();
  setInterval(run, PURGE_INTERVAL_MS).unref();
}
