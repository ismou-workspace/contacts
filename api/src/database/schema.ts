import { platformTables } from '@ismou-workspace/app-server';

/* Every table of the contacts app. Import as a namespace: `import * as schema`. */

export const { appKeys, appSessions, appSignInAttempts } = platformTables;
export { contactFavorites, contacts } from '../modules/contacts/contact.entity';
export { labelMembers, labels } from '../modules/labels/label.entity';
export { phoneSyncs } from '../modules/phones/phone-sync.entity';
export { preferences } from '../modules/preferences/preferences.entity';
