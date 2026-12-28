import { CONTACTS_API_PATHS } from '@ismou-workspace/contacts-contracts/api';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { contact, label, personPath, provider, renderContactsApp } from '../support/contacts-app';

const google = provider('google', 'Google', {
  operations: ['list', 'read', 'create', 'update', 'delete'],
});

async function moveToGoogle() {
  fireEvent.keyDown(await screen.findByRole('button', { name: 'More actions' }), { key: 'Enter' });
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Move to' }));
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Google' }));
}

describe('moving a contact', () => {
  it('copies it, removes the original and carries its labels', async () => {
    const grace = contact();
    const { requests, router, state } = renderContactsApp({
      path: personPath(grace),
      contacts: [grace],
      providers: [provider('contacts', 'Contacts'), google],
      labels: [label('Family', [grace])],
    });
    await moveToGoogle();
    expect(await screen.findByText('Moved to Google')).toBeDefined();
    expect(state.contacts.map((one) => one.providerId)).toEqual(['google']);
    expect(requests('POST', CONTACTS_API_PATHS.memberMove).map((one) => one.body)).toEqual([
      expect.objectContaining({ from: expect.objectContaining({ contactId: grace.id }) }),
    ]);
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(personPath(state.contacts[0] ?? grace)),
    );
  });

  it('asks first when the photo would be lost', async () => {
    const grace = contact({
      avatar: { kind: 'file', fileId: crypto.randomUUID(), url: 'http://web.test/photo.jpg' },
    });
    const { requests } = renderContactsApp({
      path: personPath(grace),
      contacts: [grace],
      providers: [provider('contacts', 'Contacts'), google],
    });
    await moveToGoogle();
    expect(await screen.findByText('Move without the photo?')).toBeDefined();
    expect(requests('POST', 'contacts.contact')).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Move' }));
    expect(await screen.findByText('Moved to Google, without the photo')).toBeDefined();
  });
});
