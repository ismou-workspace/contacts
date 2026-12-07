import { relayed } from '@ismou-workspace/app-react';
import { CONTACT_TYPE_ID } from '@ismou-workspace/contacts-contracts';
import { CORE_API_PATHS, fillPath } from '@ismou-workspace/contracts';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { contactEntity, ME } from '../../support/contact-fixtures';
import {
  CONTACT_PROVIDER,
  contactPagePath,
  GOOGLE_PROVIDER,
  renderContactsApp,
} from '../../support/render-contacts-app';

const GRACE = contactEntity(
  {
    firstName: 'Grace',
    lastName: 'Hopper',
    email: 'grace@example.com',
    phone: '+1 555 0100',
    company: 'US Navy',
  },
  { createdAt: '2026-08-01T10:00:00.000Z', updatedAt: '2026-11-20T10:00:00.000Z' },
);
const ALAN = contactEntity(
  {
    firstName: 'Alan',
    lastName: 'Turing',
    email: 'alan@example.com',
    createdBy: { accountId: ME, appId: 'google' },
  },
  {
    providerId: 'google',
    id: 'people-c42',
    url: 'http://google.test/contacts/people-c42',
    createdAt: '2026-11-25T10:00:00.000Z',
    updatedAt: '2026-11-25T10:00:00.000Z',
  },
);
const LINUS = contactEntity(
  { firstName: 'Linus', lastName: 'Torvalds' },
  { createdAt: '2026-01-01T10:00:00.000Z', updatedAt: '2026-01-01T10:00:00.000Z' },
);

const RELAYED_LIST = relayed(fillPath(CORE_API_PATHS.entities, { type: CONTACT_TYPE_ID }));

/** Opens the palette from the sidebar, once the app has loaded. */
async function openPalette() {
  fireEvent.click(await screen.findByRole('button', { name: 'Search in Contacts' }));
  return screen.findByRole('combobox', { name: 'Search in Contacts' });
}

/** The options the palette shows, as their text. */
function optionTexts() {
  return within(screen.getByRole('listbox'))
    .queryAllByRole('option')
    .map((option) => option.textContent);
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('the frame', () => {
  it('opens the app switcher from the app name and holds the account', async () => {
    renderContactsApp({ contacts: [GRACE] });

    expect(await screen.findByRole('button', { name: 'Contacts, switch app' })).toBeDefined();
    expect(screen.getByText('ada@example.com')).toBeDefined();
  });
});

describe('the search across the app', () => {
  it('opens on Ctrl K with the contacts created or changed last', async () => {
    renderContactsApp({
      providers: [CONTACT_PROVIDER, GOOGLE_PROVIDER],
      contacts: [LINUS, GRACE, ALAN],
    });
    await screen.findByRole('link', { name: /^Grace Hopper/ });

    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });

    const recent = await screen.findByRole('group', { name: 'Recent contacts' });
    const options = within(recent).getAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual([
      'Alan Turingalan@example.com',
      'Grace Hoppergrace@example.com · +1 555 0100 · US Navy',
      'Linus Torvalds',
    ]);
    // Several providers answer: each contact names its own.
    expect(within(options[0] as HTMLElement).getByRole('img', { name: 'In Google' })).toBeDefined();
  });

  it('searches every provider once typing settles, then opens the contact found in the list', async () => {
    const app = renderContactsApp({
      providers: [CONTACT_PROVIDER, GOOGLE_PROVIDER],
      contacts: [GRACE, ALAN, LINUS],
      path: '/?view=shared',
    });

    fireEvent.change(await openPalette(), { target: { value: ' turing ' } });

    const found = await screen.findByRole('group', { name: 'Contacts' });
    await waitFor(() =>
      expect(
        within(found)
          .getAllByRole('option')
          .map((option) => option.textContent),
      ).toEqual(['Alan Turingalan@example.com']),
    );
    expect(app.requests('GET', RELAYED_LIST).map(({ search }) => search.get('search'))).toContain(
      'turing',
    );

    fireEvent.click(within(found).getByRole('option'));

    // The palette closes, and the contact opens beside every contact.
    await waitFor(() => expect(screen.queryByRole('combobox')).toBeNull());
    expect(app.router.state.location.pathname).toBe(contactPagePath(ALAN));
    expect(app.router.state.location.search).toBe('');
    expect(await screen.findByRole('region', { name: 'Alan Turing' })).toBeDefined();
  });

  it('opens every result in the list searched', async () => {
    const app = renderContactsApp({ contacts: [GRACE, ALAN, LINUS] });

    fireEvent.change(await openPalette(), { target: { value: 'example' } });
    await waitFor(() => expect(optionTexts()).toHaveLength(3));
    fireEvent.click(screen.getByRole('option', { name: 'See all results for “example”' }));

    expect(await screen.findByText('2 results for “example”')).toBeDefined();
    expect(app.router.state.location.search).toBe('?q=example');
    expect(screen.getByLabelText('Search contacts')).toHaveProperty('value', 'example');
    expect(screen.queryByRole('link', { name: /^Linus/ })).toBeNull();
  });

  it('says when nobody matches', async () => {
    renderContactsApp({ contacts: [GRACE] });

    fireEvent.change(await openPalette(), { target: { value: 'nobody' } });

    expect(await screen.findByText('No results for “nobody”')).toBeDefined();
    expect(screen.queryByRole('option')).toBeNull();
  });
});
