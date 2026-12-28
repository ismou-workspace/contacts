import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { survivorOf } from '../../src/features/duplicates/merge';
import { contact, renderContactsApp, shared } from '../support/contacts-app';

const writable = () => ({ edit: true, remove: 'trash' as const });
const phones = [{ number: '06 00 00 00 51', type: 'mobile' as const, label: null }];

describe('which of two is kept', () => {
  it('keeps the one that can be written, then this app’s, then the older', () => {
    const mine = contact({}, { createdAt: '2026-02-01T00:00:00Z' });
    const google = contact({}, { providerId: 'google', createdAt: '2026-01-01T00:00:00Z' });
    expect(survivorOf([google, mine], writable)?.survivor).toBe(mine);
    const older = contact({}, { createdAt: '2025-01-01T00:00:00Z' });
    expect(survivorOf([mine, older], writable)?.survivor).toBe(older);
    const view = shared({ firstName: 'Tom' });
    const abilities = (one: typeof mine) =>
      one === view ? { edit: false, remove: 'leave' as const } : writable();
    expect(survivorOf([view, mine], abilities)).toBeNull();
  });
});

describe('merging', () => {
  const two = () => [
    contact({ firstName: 'Tom', lastName: '', phones }),
    contact(
      { firstName: 'Tom', lastName: 'Workshop', phones, company: 'Sawmill' },
      { createdAt: '2026-02-01T00:00:00Z' },
    ),
  ];

  it('gives the survivor the rest, bins the other, and takes it back', async () => {
    const { state } = renderContactsApp({ path: '/duplicates', contacts: two() });
    fireEvent.click(await screen.findByRole('button', { name: 'Merge' }));
    expect(await screen.findByText('“Tom Workshop” merged into Tom')).toBeDefined();
    expect(state.contacts.map((one) => one.data.company)).toEqual(['Sawmill']);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(state.contacts).toHaveLength(2));
  });

  it('puts the survivor back when the other won’t go', async () => {
    const { state, requests } = renderContactsApp({
      path: '/duplicates',
      contacts: two(),
      intercept: ({ path }) =>
        path.endsWith('/operations/trash')
          ? Response.json({ error: { message: 'No.' } }, { status: 500 })
          : undefined,
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Merge' }));
    await waitFor(() => expect(requests('PATCH')).toHaveLength(2));
    await waitFor(() =>
      expect(state.contacts.map((one) => one.data.company)).toEqual([null, 'Sawmill']),
    );
  });
});
