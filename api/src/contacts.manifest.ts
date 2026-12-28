import { calendarType, eventType } from '@ismou-workspace/calendar-contracts';
import { contactType } from '@ismou-workspace/contacts-contracts';
import type { AppManifestDeclaration } from '@ismou-workspace/contracts';
import { driveItemType } from '@ismou-workspace/drive-contracts';
import { emailType, mailboxType } from '@ismou-workspace/mail-contracts';

export const contactsManifest: AppManifestDeclaration = {
  id: 'contacts',
  name: 'Contacts',
  description: 'Keep track of the people you work with, wherever their contacts live.',
  tint: 'mint',
  goKey: 'c',
  settings: { scopes: ['account'], place: 'apps' },
  search: '/all',
  commands: [
    { id: 'new-contact', icon: 'user-plus', path: '/new', shortcut: 'c' },
    { id: 'find-duplicates', icon: 'copy', path: '/duplicates' },
  ],
  messages: {
    en: {
      commands: {
        'new-contact': { label: 'New contact', keywords: ['add', 'person'] },
        'find-duplicates': { label: 'Find duplicate contacts', keywords: ['merge'] },
      },
    },
    fr: {
      commands: {
        'new-contact': { label: 'Nouveau contact', keywords: ['ajouter', 'personne'] },
        'find-duplicates': {
          label: 'Trouver les contacts en double',
          keywords: ['fusionner', 'doublons'],
        },
      },
    },
  },
  permissions: [
    'account:read',
    'directory:read',
    'contacts.contact:read',
    'contacts.contact:write',
    'contacts.contact:share',
    // Used only: what a contact and the account have in common.
    'calendar.event:read',
    'mail.email:read',
    'drive.item:read',
  ],
  // With the types they live in, whose permissions are not asked.
  types: [contactType, calendarType, eventType, mailboxType, emailType, driveItemType],
};
