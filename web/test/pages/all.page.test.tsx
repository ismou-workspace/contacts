import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  ALL_PERMISSIONS,
  contact,
  label,
  renderContactsApp,
  shared,
} from '../support/contacts-app';

const named = (firstName: string) => contact({ firstName, lastName: '' });

describe('All', () => {
  it('filters by what the address says', async () => {
    const tagged = named('Ada');
    renderContactsApp({
      contacts: [tagged, named('Bea'), shared({ firstName: 'Cleo', lastName: '' })],
      labels: [label('Family', [tagged])],
      path: '/all?show=unlabelled',
    });
    expect(await screen.findByText('2 people')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Ada' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /No label/ }));
    expect(await screen.findByText('3 people')).toBeDefined();
  });

  it('says who shared what, and what may be done with it', async () => {
    renderContactsApp({
      contacts: [shared({ firstName: 'Vet', lastName: '' }, ['read', 'write'])],
      path: '/all?show=shared',
    });
    expect(await screen.findByText('Shared by Camille, can edit')).toBeDefined();
  });

  it('deletes the chosen contacts that may be, and takes it back', async () => {
    const mine = named('Ada');
    const { requests, state } = renderContactsApp({
      contacts: [mine, shared({ firstName: 'Bea', lastName: '' })],
    });
    const row = await screen.findByRole('button', { name: /^Ada/ });
    fireEvent.click(row, { ctrlKey: true });
    fireEvent.click(screen.getByRole('button', { name: /^Bea/ }));
    expect(screen.getByRole('toolbar').textContent).toContain('2 selected');
    fireEvent.keyDown(window, { key: 'Delete' });
    expect(await screen.findByText('1 contact deleted, 1 is read-only')).toBeDefined();
    expect(state.trashed.map((one) => one.id)).toEqual([mine.id]);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(requests('POST', '/operations/restore')).toHaveLength(1));
  });
});

describe('Favourites', () => {
  it('shows no events without the permission to read them', async () => {
    const { requests } = renderContactsApp({
      path: '/favourites',
      contacts: [
        contact({
          favorite: true,
          emails: [{ address: 'g@example.com', type: 'home', label: null }],
        }),
      ],
      permissions: ALL_PERMISSIONS.filter((permission) => permission !== 'calendar.event:read'),
    });
    await screen.findByRole('list', { name: 'Favourites' });
    expect(screen.queryByText('Upcoming events')).toBeNull();
    expect(requests('GET', 'calendar.event')).toEqual([]);
  });

  it('says how to have some', async () => {
    renderContactsApp({ path: '/favourites', contacts: [contact()] });
    expect(await screen.findByText('No favourites yet')).toBeDefined();
  });
});
