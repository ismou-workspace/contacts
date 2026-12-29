import type { Entity } from '@ismou-workspace/contracts';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  type ContactsAppOptions,
  contact,
  personPath,
  provider,
  renderContactsApp,
  shared,
} from '../support/contacts-app';

const tom = contact({
  firstName: 'Tom',
  lastName: '',
  emails: [{ address: 'tom@example.com', type: 'home', label: null }],
  phones: [{ number: '06 00 00 00 51', type: 'mobile', label: null }],
  relations: [
    { name: 'Lou', type: 'friend', label: null },
    { name: 'Nobody', type: 'friend', label: null },
  ],
});
const lou = contact({ firstName: 'Lou', lastName: '' });
const open = (one = tom, options: ContactsAppOptions = {}) =>
  renderContactsApp({ path: personPath(one), contacts: [...new Set([tom, lou, one])], ...options });

const field = (name: string) => screen.getByRole<HTMLInputElement>('textbox', { name });
const edit = async (line: string) =>
  fireEvent.click(await screen.findByRole('button', { name: `Edit: ${line}` }));
const enter = (name: string) => fireEvent.keyDown(field(name), { key: 'Enter' });

describe('a person', () => {
  it('can be made a favourite though its provider offers no star', async () => {
    const yanis = contact({ firstName: 'Yanis', lastName: '' }, { providerId: 'google' });
    open(yanis, {
      providers: [
        provider('contacts', 'Contacts'),
        provider('google', 'Google', { operations: ['list', 'read', 'update'] }),
      ],
    });
    expect(await screen.findByRole('button', { name: 'Add to favourites' })).toBeDefined();
  });

  it('changes its photo only on Save, which waits for a change', async () => {
    const { requests } = open();
    fireEvent.click(await screen.findByRole('button', { name: 'Change photo' }));
    const save = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Save' });
    expect(save().disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Generate a pattern' }));
    expect(save().disabled).toBe(false);
    expect(requests('POST')).toEqual([]);
    fireEvent.click(save());
    await waitFor(() => expect(requests('POST')).toHaveLength(1));
  });

  it('says a gone contact in the places, not in a head of its own', async () => {
    const ghost = contact({ firstName: 'Ghost', lastName: '' });
    renderContactsApp({ path: personPath(ghost), contacts: [lou] });
    expect(await screen.findByText('This contact no longer exists')).toBeDefined();
    expect(screen.getByText('Favourites')).toBeDefined();
  });

  it('saves the one list that changed, and takes it back', async () => {
    const { requests } = open();
    await edit('Phone (mobile)');
    fireEvent.change(field('Phone'), { target: { value: '06 00 00 00 55' } });
    enter('Phone');
    expect(await screen.findByText('Saved')).toBeDefined();
    expect(requests('PATCH').map((one) => one.body)).toEqual([
      { phones: [{ number: '06 00 00 00 55', type: 'mobile', label: null }] },
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(requests('PATCH')).toHaveLength(2));
  });

  it('refuses an address that is none, and keeps the text the server didn’t take', async () => {
    let down = true;
    const { requests } = open(tom, {
      intercept: ({ method }) =>
        method === 'PATCH' && down
          ? Response.json({ error: { message: 'Down.' } }, { status: 503 })
          : undefined,
    });
    await edit('Email (personal)');
    fireEvent.change(field('Email'), { target: { value: 'tom@home' } });
    enter('Email');
    expect(await screen.findByText('Enter a valid email address.')).toBeDefined();
    expect(requests('PATCH')).toEqual([]);
    fireEvent.change(field('Email'), { target: { value: 'tom@home.example' } });
    enter('Email');
    expect(await screen.findByText(/Your text is still here/)).toBeDefined();
    expect(field('Email').value).toBe('tom@home.example');
    down = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Saved')).toBeDefined();
  });

  it('adds no more than twenty of a kind', async () => {
    const full = contact({
      phones: Array.from({ length: 20 }, (_, index) => ({
        number: `06 ${index}`,
        type: 'mobile' as const,
        label: null,
      })),
    });
    open(full);
    fireEvent.keyDown(await screen.findByRole('button', { name: 'Add' }), { key: 'Enter' });
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Phone' }));
    expect(await screen.findByText('You can add up to 20')).toBeDefined();
  });

  it('opens the person a relation names, or says there is none', async () => {
    const { router } = open();
    fireEvent.click(await screen.findByRole('button', { name: 'Nobody' }));
    expect(await screen.findByText('No contact with this name')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Lou' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(personPath(lou)));
  });

  it('can only be read when shared to view', async () => {
    open(shared({ firstName: 'Bakery', lastName: '', note: 'Closed on Wednesdays.' }));
    expect(await screen.findByText(/You can view it but not change it/)).toBeDefined();
    expect(screen.queryByRole('button', { name: /^Edit:/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Change photo' })).toBeNull();
    // Labels and the favourite are the reader's own.
    expect(screen.getByRole('button', { name: 'Labels' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Add to favourites' })).toBeDefined();
  });
});

const email = (subject: string): Entity => ({
  type: 'mail.email',
  providerId: 'mail.email',
  ownerId: 'x',
  id: subject,
  parent: null,
  url: null,
  createdAt: null,
  updatedAt: null,
  place: null,
  access: { permissions: ['read'], via: null },
  data: {
    mailboxId: 'm',
    folders: [],
    threadId: null,
    messageId: null,
    inReplyTo: null,
    subject,
    from: { name: null, address: 'tom@example.com' },
    date: '2026-03-01T10:00:00.000Z',
    snippet: '',
    size: null,
    unread: false,
    flagged: false,
    answered: false,
    draft: false,
  },
});

describe('events, emails and files', () => {
  it('asks by address, and a type that fails leaves the others', async () => {
    const { requests } = open(tom, {
      others: { 'mail.email': [email('The jigsaw')] },
      intercept: ({ path }) =>
        path.endsWith('calendar.event')
          ? Response.json({ error: { message: 'Down.' } }, { status: 503 })
          : undefined,
    });
    expect(await screen.findByText('The jigsaw')).toBeDefined();
    expect(screen.getByText('Events, emails and files')).toBeDefined();
    expect(requests('GET', 'mail.email')[0]?.search.get('with')).toBe('tom@example.com');
  });

  it('is absent without an address, and nothing is asked', async () => {
    const { requests } = open(lou);
    await screen.findByText('No details yet');
    expect(screen.queryByText('Events, emails and files')).toBeNull();
    expect(requests('GET', 'mail.email')).toEqual([]);
    expect(requests('GET', 'calendar.event')).toEqual([]);
  });
});

describe('New contact', () => {
  it('is filled from the address, never creates by itself, and wants a first name', async () => {
    const { requests, router } = renderContactsApp({ path: '/new?email=ada@example.com' });
    const address = await screen.findByRole<HTMLInputElement>('textbox', { name: 'Email' });
    expect(address.value).toBe('ada@example.com');
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(await screen.findByText('Enter a first name.')).toBeDefined();
    expect(requests('POST', 'contacts.contact')).toEqual([]);
    fireEvent.change(field('First name'), { target: { value: 'Ada' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(await screen.findByText('Ada added to your contacts')).toBeDefined();
    expect(router.state.location.pathname).toMatch(/^\/contacts\/contacts\//);
  });
});

describe('who has access', () => {
  it('is an icon on a contact shared with the account, and absent on its own', async () => {
    const theirs = shared({ firstName: 'Ines', lastName: '' }, ['read', 'write', 'share']);
    open(theirs);
    expect(await screen.findByRole('button', { name: 'Who has access' })).toBeDefined();
    cleanup();

    open(contact({ firstName: 'Mira', lastName: '' }));
    await screen.findByText('You can edit and share it');
    expect(screen.queryByRole('button', { name: 'Who has access' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Access' })).toBeNull();
  });
});
