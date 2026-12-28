import type { ContactSort } from '@ismou-workspace/contacts-contracts/api';
import type { Locale } from '@ismou-workspace/contracts';

/* The words of the Contacts settings, which the core draws. */

const en = {
  title: 'Contacts',
  display: 'Display',
  sortBy: 'Sort by',
  sorts: { 'first-name': 'First name', 'last-name': 'Last name' } satisfies Record<
    ContactSort,
    string
  >,
  sorted: { 'first-name': 'Sorted by first name', 'last-name': 'Sorted by last name' },
  photos: 'Show photos in lists',
  importExport: 'Import and export',
  import: 'Import',
  importHint: 'A .vcf or .csv file',
  importFile: 'File',
  export: 'Export all',
  exportHint: 'As .vcf',
  duplicates: 'Find duplicates',
  phone: 'On your phone',
  android: 'Sync with Android',
  androidHint: 'Show your contacts in the Contacts and Phone apps',
  noContacts: 'No contacts found in this file.',
  imported: (count: number, skipped: number) =>
    `${count} ${count === 1 ? 'contact' : 'contacts'} imported${
      skipped ? `, ${skipped} couldn’t be read` : ''
    }`,
  review: 'To review',
  install: 'Install the Ismou Contacts app on your Android phone, then turn on sync there.',
  devices: 'Your phones',
  states: { on: 'On', off: 'Off', blocked: 'To review', failed: 'To review' },
  lastSync: (when: string) => `Last sync: ${when}`,
  neverSynced: 'Not synced yet',
  contacts: (count: number) => `${count} ${count === 1 ? 'contact' : 'contacts'}`,
  blockedTitle: 'Android is blocking access to contacts',
  blockedText: 'Allow it in your phone’s settings.',
  failedTitle: 'The last sync failed',
  failedText: 'Your Ismou server didn’t respond.',
  nextAttempt: (when: string) => `Next attempt ${when}.`,
  bothWays: 'Changes go both ways. Turn sync on or off in the app on your phone.',
  forget: 'Forget this phone',
};

export type ContactsSettingsMessages = typeof en;

const fr: ContactsSettingsMessages = {
  title: 'Contacts',
  display: 'Affichage',
  sortBy: 'Trier par',
  sorts: { 'first-name': 'Prénom', 'last-name': 'Nom' },
  sorted: { 'first-name': 'Triés par prénom', 'last-name': 'Triés par nom' },
  photos: 'Afficher les photos dans les listes',
  importExport: 'Importer et exporter',
  import: 'Importer',
  importHint: 'Un fichier .vcf ou .csv',
  importFile: 'Fichier',
  export: 'Tout exporter',
  exportHint: 'En .vcf',
  duplicates: 'Trouver les doublons',
  phone: 'Sur votre téléphone',
  android: 'Synchroniser avec Android',
  androidHint: 'Vos contacts dans les apps Contacts et Téléphone',
  noContacts: 'Aucun contact dans ce fichier.',
  imported: (count, skipped) =>
    `${count} ${count === 1 ? 'contact importé' : 'contacts importés'}${
      skipped ? `, ${skipped} ${skipped === 1 ? 'illisible' : 'illisibles'}` : ''
    }`,
  review: 'À vérifier',
  install:
    'Installez l’app Contacts d’Ismou sur votre téléphone Android, puis activez-y la synchronisation.',
  devices: 'Vos téléphones',
  states: { on: 'Activée', off: 'Désactivée', blocked: 'À vérifier', failed: 'À vérifier' },
  lastSync: (when) => `Dernière synchronisation : ${when}`,
  neverSynced: 'Pas encore synchronisé',
  contacts: (count) => `${count} ${count === 1 ? 'contact' : 'contacts'}`,
  blockedTitle: 'Android bloque l’accès aux contacts',
  blockedText: 'Autorisez-le dans les réglages du téléphone.',
  failedTitle: 'La dernière synchronisation a échoué',
  failedText: 'Votre serveur Ismou n’a pas répondu.',
  nextAttempt: (when) => `Prochain essai ${when}.`,
  bothWays:
    'Les changements vont dans les deux sens. Activez ou désactivez la synchronisation dans l’app du téléphone.',
  forget: 'Oublier ce téléphone',
};

export const CONTACTS_SETTINGS_MESSAGES: Record<Locale, ContactsSettingsMessages> = { en, fr };
