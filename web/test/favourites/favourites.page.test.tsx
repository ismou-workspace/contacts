import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { contact, renderContactsApp } from '../support/contacts-app';

/** `--MM-DD`, some days from now. */
const inDays = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return `--${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

describe('upcoming events', () => {
  it('holds the favourites’ birthdays of the next three weeks, and no other’s', async () => {
    const { requests } = renderContactsApp({
      path: '/favourites',
      contacts: [
        contact({
          favorite: true,
          birthday: inDays(3),
          emails: [{ address: 'grace@example.com', type: 'home', label: null }],
        }),
        contact({ firstName: 'Ada', lastName: '', birthday: inDays(3) }),
        contact({ firstName: 'Bea', lastName: '', favorite: true, birthday: inDays(60) }),
      ],
    });
    expect(await screen.findByText('Grace Hopper’s birthday')).toBeDefined();
    expect(screen.queryByText('Ada’s birthday')).toBeNull();
    expect(screen.queryByText('Bea’s birthday')).toBeNull();
    expect(requests('GET', 'calendar.event')[0]?.search.get('with')).toBe('grace@example.com');
  });
});

describe('favourites', () => {
  it('keeps them in the order they were added, not alphabetically', async () => {
    renderContactsApp({
      path: '/favourites',
      contacts: [
        contact({ firstName: 'Zoe', lastName: '', favorite: true }),
        contact({ firstName: 'Ada', lastName: '', favorite: true }),
      ],
    });
    const zoe = await screen.findByRole('button', { name: /^Zoe/ });
    const ada = await screen.findByRole('button', { name: /^Ada/ });
    expect(zoe.compareDocumentPosition(ada) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Display' })).toBeDefined();
  });
});
