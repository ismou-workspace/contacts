import type { SettingsDefinition } from '@ismou-workspace/app-server';
import { CONTACT_SORTS, MAX_IMPORT_BYTES } from '@ismou-workspace/contacts-contracts/api';
import type { Locale, SettingsBlock, SettingsPage } from '@ismou-workspace/contracts';
import { FieldError } from '@ismou-workspace/server-kit';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import type { ContactsExport } from '../export/contacts-export.service';
import type { ImportService } from '../imports/import.service';
import type { PhoneSync } from '../phones/phone-sync.repository';
import type { PhoneSyncService } from '../phones/phone-sync.service';
import type { PreferencesService } from '../preferences/preferences.service';
import {
  CONTACTS_SETTINGS_MESSAGES,
  type ContactsSettingsMessages,
} from './contacts-settings.messages';

export interface ContactsSettingsOptions {
  preferences: PreferencesService;
  imports: ImportService;
  exports: ContactsExport;
  phones: PhoneSyncService;
}

const SortSchema = z.enum(CONTACT_SORTS);
const RELATIVE_UNITS = [
  ['day', 24 * 60 * 60 * 1000],
  ['hour', 60 * 60 * 1000],
  ['minute', 60 * 1000],
] as const;

/** "10 minutes ago", "in 1 hour". */
function relative(date: Date, locale: Locale): string {
  // To the minute first: 59 minutes and 59 seconds are an hour.
  const elapsed = Math.round((date.getTime() - Date.now()) / 60_000) * 60_000;
  const [unit, size] =
    RELATIVE_UNITS.find(([, size]) => Math.abs(elapsed) >= size) ?? RELATIVE_UNITS[2];
  return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(
    Math.round(elapsed / size),
    unit,
  );
}

const needsReview = (phones: readonly PhoneSync[]) =>
  phones.some(({ state }) => state === 'blocked' || state === 'failed');

function androidBlocks(
  phones: readonly PhoneSync[],
  words: ContactsSettingsMessages,
  locale: Locale,
): SettingsBlock[] {
  const blocks: SettingsBlock[] = [];
  if (phones.length === 0) {
    blocks.push({ block: 'text', text: words.install, format: 'plain' });
  } else {
    blocks.push({
      block: 'list',
      id: 'phones',
      title: words.devices,
      items: phones.map((phone) => ({
        id: phone.deviceId,
        title: phone.name,
        media: { icon: 'device-mobile' },
        status: {
          tone: phone.state === 'on' ? 'success' : phone.state === 'off' ? 'neutral' : 'warning',
          label: words.states[phone.state],
        },
        description: [
          phone.lastSyncAt ? words.lastSync(relative(phone.lastSyncAt, locale)) : words.neverSynced,
          ...(phone.count === null ? [] : [words.contacts(phone.count)]),
        ].join(', '),
        actions: [{ id: 'forget-phone', label: words.forget }],
      })),
    });
  }
  if (phones.some(({ state }) => state === 'blocked')) {
    blocks.push({
      block: 'notice',
      tone: 'warning',
      title: words.blockedTitle,
      text: words.blockedText,
    });
  }
  const failed = phones.find(({ state }) => state === 'failed');
  if (failed) {
    const next = failed.nextAttemptAt && words.nextAttempt(relative(failed.nextAttemptAt, locale));
    blocks.push({
      block: 'notice',
      tone: 'warning',
      title: words.failedTitle,
      text: next ? `${words.failedText} ${next}` : words.failedText,
    });
  }
  blocks.push({ block: 'text', text: words.bothWays, format: 'plain' });
  return blocks;
}

/**
 * The Contacts settings of an account (scope `account`). `services` is read at each call: the
 * platform takes its settings before the services exist.
 */
export function createContactsSettings(services: ContactsSettingsOptions): SettingsDefinition {
  function main(accountId: string, locale: Locale): SettingsPage {
    const words = CONTACTS_SETTINGS_MESSAGES[locale];
    const { sortBy, photosInLists } = services.preferences.get(accountId);
    return {
      title: words.title,
      blocks: [
        {
          block: 'section',
          title: words.display,
          fields: [
            {
              kind: 'choice',
              id: 'sort-by',
              label: words.sortBy,
              value: sortBy,
              options: CONTACT_SORTS.map((value) => ({ value, label: words.sorts[value] })),
            },
            { kind: 'toggle', id: 'photos', label: words.photos, value: photosInLists },
          ],
        },
        {
          block: 'section',
          title: words.importExport,
          actions: [
            {
              id: 'import',
              label: words.import,
              icon: 'upload-simple',
              form: {
                title: words.import,
                text: words.importHint,
                submit: words.import,
                blocks: [
                  {
                    block: 'section',
                    fields: [
                      {
                        kind: 'file',
                        id: 'file',
                        label: words.importFile,
                        accept: '.vcf,.csv,text/vcard,text/csv',
                        maxBytes: MAX_IMPORT_BYTES,
                        required: true,
                      },
                    ],
                  },
                ],
              },
            },
            { id: 'export', label: words.export, icon: 'download-simple', download: true },
            {
              id: 'duplicates',
              label: words.duplicates,
              icon: 'copy',
              to: { path: '/duplicates' },
            },
          ],
        },
        {
          block: 'section',
          title: words.phone,
          note: words.androidHint,
          actions: [
            {
              id: 'open-android',
              label: words.android,
              icon: 'device-mobile',
              to: { page: 'android' },
            },
          ],
        },
      ],
    };
  }

  return {
    overview({ accountId, locale }) {
      const words = CONTACTS_SETTINGS_MESSAGES[locale];
      const entry = (field: string, label: string, keywords?: string[]) => ({
        label,
        page: 'main',
        field,
        ...(keywords && { keywords }),
      });
      return {
        summary: words.sorted[services.preferences.get(accountId).sortBy],
        ...(needsReview(services.phones.list(accountId)) && {
          attention: { tone: 'warning' as const, label: words.review },
        }),
        entries: [
          entry('sort-by', words.sortBy),
          entry('photos', words.photos),
          entry('import', words.import, ['vcf', 'csv']),
          entry('export', words.export, ['vcf']),
          entry('duplicates', words.duplicates),
          entry('open-android', words.android, ['android']),
        ],
      };
    },

    pages: {
      main: {
        page: ({ accountId, locale }) => main(accountId, locale),
        fields: {
          'sort-by': ({ accountId, value }) =>
            services.preferences.set(accountId, { sortBy: SortSchema.parse(value) }),
          photos: ({ accountId, value }) =>
            services.preferences.set(accountId, { photosInLists: z.boolean().parse(value) }),
        },
      },
      android: {
        page({ accountId, locale }) {
          const words = CONTACTS_SETTINGS_MESSAGES[locale];
          return {
            title: words.android,
            blocks: androidBlocks(services.phones.list(accountId), words, locale),
          };
        },
      },
    },

    actions: {
      async import({ accountId, locale, files }) {
        const words = CONTACTS_SETTINGS_MESSAGES[locale];
        const file = files.file;
        if (!file) throw new HTTPException(400, { message: 'Expected a file.' });
        const { id, imported, skipped } = await services.imports.importFile(accountId, file);
        if (id === null) throw new FieldError({ file: words.noContacts });
        return {
          message: words.imported(imported, skipped),
          undo: { action: 'undo-import', call: { input: { id } } },
        };
      },

      async 'undo-import'({ accountId, input }) {
        await services.imports.undo(accountId, z.uuidv4().parse(input.id));
        return {};
      },

      export: ({ accountId }) => services.exports.download(accountId),

      'forget-phone'({ accountId, item }) {
        if (item) services.phones.forget(accountId, item);
        return {};
      },
    },
  };
}
