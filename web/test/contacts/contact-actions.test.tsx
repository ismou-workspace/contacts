import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { contact, personPath, provider, renderContactsApp, shared } from '../support/contacts-app';

const menu = async () => {
  fireEvent.keyDown(await screen.findByRole('button', { name: 'More actions' }), { key: 'Enter' });
  await screen.findByRole('menu');
  return screen.getAllByRole('menuitem').map((item) => item.textContent);
};

const google = provider('google', 'Google', {
  operations: ['list', 'read', 'create', 'update', 'delete'],
});
const providers = [provider('contacts', 'Contacts'), google];

describe('a contact’s menu', () => {
  it('offers what can be done with one’s own', async () => {
    const one = contact();
    renderContactsApp({ path: personPath(one), contacts: [one], providers });
    expect(await menu()).toEqual([
      'EditE',
      'Add a photo',
      'Share contact',
      'Move to',
      'Export',
      'Delete',
    ]);
  });

  it('leaves a shared one that can only be viewed', async () => {
    const one = shared({ firstName: 'Bakery' });
    renderContactsApp({ path: personPath(one), contacts: [one], providers });
    expect(await menu()).toEqual(['Who has access', 'Export', 'Remove from my contacts']);
  });

  it('opens one kept elsewhere there, without what its source can’t do', async () => {
    const one = contact({}, { providerId: 'google', url: 'http://google.test/c' });
    renderContactsApp({ path: personPath(one), contacts: [one], providers });
    expect(await menu()).toEqual([
      'EditE',
      'Share contact',
      'Open in Google',
      'Move to',
      'Export',
      'Delete',
    ]);
  });

  it('asks before moving a photo to a source that takes none, and moves the labels along', async () => {
    const one = contact({
      avatar: { kind: 'file', fileId: crypto.randomUUID(), url: 'http://core.test/p.jpg' },
    });
    const { requests } = renderContactsApp({ path: personPath(one), contacts: [one], providers });
    await menu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Move to' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Google' }));
    expect(await screen.findByText('Move without the photo?')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Move' }));
    expect(await screen.findByText('Moved to Google, without the photo')).toBeDefined();
    await waitFor(() => expect(requests('POST', '/label-members/move')).not.toEqual([]));
  });
});
