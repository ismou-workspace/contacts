import type { Entity } from '@ismou-workspace/contracts';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  ALL_PERMISSIONS,
  CAMILLE,
  contact,
  personPath,
  renderContactsApp,
} from '../support/contacts-app';

const camille = contact({
  firstName: 'Camille',
  lastName: '',
  emails: [{ address: 'camille@example.com', type: 'home', label: null }],
});

const file: Entity = {
  type: 'drive.item',
  providerId: 'drive.item',
  ownerId: CAMILLE,
  id: 'recipes',
  parent: null,
  url: null,
  createdAt: null,
  updatedAt: '2026-03-01T10:00:00.000Z',
  place: null,
  access: { permissions: ['read'], via: null },
  data: {
    kind: 'file',
    name: 'Recipes.pdf',
    contentType: 'application/pdf',
    size: 1,
    width: null,
    height: null,
    durationMs: null,
    hasThumbnail: false,
    contents: null,
    covers: [],
    version: 1,
    contentChangedAt: null,
    trashedAt: null,
    inTrash: false,
    deletesAt: null,
    createdBy: { accountId: CAMILLE, appId: 'drive' },
  },
};

const open = (permissions = ALL_PERMISSIONS) =>
  renderContactsApp({
    path: personPath(camille),
    contacts: [camille],
    others: { 'drive.item': [file] },
    permissions,
  });

describe('files with a person', () => {
  it('lists those of the account holding their address', async () => {
    open();
    expect(await screen.findByText('Recipes.pdf')).toBeDefined();
  });

  it('asks for none without the permission', async () => {
    const { requests } = open(
      ALL_PERMISSIONS.filter((permission) => permission !== 'drive.item:read'),
    );
    await screen.findByRole('button', { name: 'Edit: Email (personal)' });
    expect(screen.queryByText('Events, emails and files')).toBeNull();
    // What is shared is asked anyway: an empty list, never a file of theirs.
    expect(
      requests('GET', 'drive.item').filter((one) => !one.path.endsWith('given-shares')),
    ).toEqual([]);
  });
});
