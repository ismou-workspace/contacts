import type { RequirePermissions } from '@ismou-workspace/app-server';
import { CONTACT_TYPE_ID } from '@ismou-workspace/contacts-contracts';
import {
  CONTACTS_API_PATHS,
  type ContactsPreferences,
} from '@ismou-workspace/contacts-contracts/api';
import { typePermission } from '@ismou-workspace/contracts';
import { Hono } from 'hono';
import type { PreferencesService } from './preferences.service';

export interface PreferencesRoutesOptions {
  preferencesService: PreferencesService;
  requirePermissions: RequirePermissions;
}

/** The session's account's preferences: read here, changed in Settings only. */
export function createPreferencesRoutes({
  preferencesService,
  requirePermissions,
}: PreferencesRoutesOptions) {
  const readContacts = requirePermissions(typePermission(CONTACT_TYPE_ID, 'read'));

  return new Hono().get(CONTACTS_API_PATHS.preferences, readContacts, (context) => {
    const preferences = preferencesService.get(context.get('current').account.id);
    return context.json(preferences satisfies ContactsPreferences);
  });
}
