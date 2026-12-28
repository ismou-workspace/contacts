import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { contact, provider, renderContactsApp } from '../support/contacts-app';

describe('shared states', () => {
  it('says nothing was lost when nothing could be loaded', async () => {
    renderContactsApp({
      intercept: ({ path }) =>
        path.endsWith('/entities/contacts.contact')
          ? Response.json({ error: { message: 'Down.' } }, { status: 503 })
          : undefined,
    });
    const found = await screen.findByText('Your contacts couldn’t be loaded', undefined, {
      timeout: 20_000,
    });
    expect(found).toBeDefined();
  }, 30_000);

  it('shows the rest when a source is silent', async () => {
    renderContactsApp({
      contacts: [contact()],
      providers: [
        provider('contacts', 'Contacts'),
        provider('google', 'Google', { available: false }),
      ],
    });
    expect(await screen.findByText(/Google isn’t responding/)).toBeDefined();
    expect(screen.getByRole('button', { name: 'Grace Hopper' })).toBeDefined();
  });

  it('invites to add or import while there is nobody', async () => {
    renderContactsApp();
    expect(await screen.findByText('No contacts yet')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Import' })).toBeDefined();
  });

  it('offers to clear a search that finds nothing', async () => {
    const { router } = renderContactsApp({ contacts: [contact()], path: '/all?q=dromedary' });
    fireEvent.click(await screen.findByRole('button', { name: 'Clear search' }));
    expect(await screen.findByRole('button', { name: 'Grace Hopper' })).toBeDefined();
    expect(router.state.location.search).toBe('');
  });

  it('says a contact is gone', async () => {
    renderContactsApp({ path: '/contacts/contacts/nobody/nothing', contacts: [contact()] });
    expect(await screen.findByText('This contact no longer exists')).toBeDefined();
  });

  it('says a label is gone', async () => {
    renderContactsApp({ path: '/labels/nothing' });
    expect(await screen.findByText('This label no longer exists')).toBeDefined();
  });
});
