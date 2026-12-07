import { relayed } from '@ismou-workspace/app-react';
import { CONTACT_TYPE_ID } from '@ismou-workspace/contacts-contracts';
import { CONTACTS_API_PATHS, type Label } from '@ismou-workspace/contacts-contracts/api';
import { CORE_API_PATHS, fillPath } from '@ismou-workspace/contracts';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { contactEntity, ME, providerSummary, SOMEONE_ELSE } from '../support/contact-fixtures';
import {
  CONTACT_PROVIDER,
  contactPagePath,
  GOOGLE_PROVIDER,
  READ_ONLY,
  relayedContactPath,
  renderContactsApp,
} from '../support/render-contacts-app';

const GRACE = contactEntity({
  firstName: 'Grace',
  lastName: 'Hopper',
  email: 'grace@example.com',
  company: 'US Navy',
});
const ALAN = contactEntity(
  { firstName: 'Alan', lastName: 'Turing', createdBy: { accountId: ME, appId: 'google' } },
  { providerId: 'google', id: 'people-c42', url: 'http://google.test/contacts/people-c42' },
);
/** Shared with the account, to read only. */
const LINUS = contactEntity(
  { firstName: 'Linus', lastName: '' },
  {
    ownerId: SOMEONE_ELSE,
    access: { permissions: ['read'], via: { type: CONTACT_TYPE_ID, id: 'shared-id' } },
  },
);

const WORK: Label = {
  id: '4e5f6a7b-8c9d-4e0f-a1b2-c3d4e5f6a7b8',
  name: 'Work',
  color: 'green',
  members: [{ providerId: 'google', ownerId: ME, contactId: ALAN.id }],
};

const RELAYED_CREATIONS = relayed(fillPath(CORE_API_PATHS.entities, { type: CONTACT_TYPE_ID }));

function contactLink(name: string) {
  return screen.findByRole('link', { name: new RegExp(`^${name}`) });
}

/** Opens the menu of the contact open in its panel. */
async function openMenuOf(name: string) {
  const detail = await screen.findByRole('region', { name });
  fireEvent.click(within(detail).getByRole('button', { name: `Actions for ${name}` }));
  return screen.findByRole('menu', { name: `Actions for ${name}` });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('the contact list', () => {
  it('lists the contacts of every provider together, each with its provider', async () => {
    renderContactsApp({
      providers: [CONTACT_PROVIDER, GOOGLE_PROVIDER],
      contacts: [GRACE, ALAN, LINUS],
    });

    const alan = await contactLink('Alan Turing');
    expect(within(alan).getByRole('img', { name: 'In Google' })).toBeDefined();
    expect(
      within(await contactLink('Grace Hopper')).getByText('US Navy · grace@example.com'),
    ).toBeDefined();
    // Contacts shared with the account are there too.
    expect(await contactLink('Linus')).toBeDefined();
    expect(screen.getByText('3 people')).toBeDefined();
    expect(
      screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual(['A1', 'G1', 'L1']);
    expect(
      screen.getByRole('link', {
        name: /^Shared with me/,
        description: '1 contact shared with you',
      }),
    ).toBeDefined();
  });

  it('names no provider when every contact comes from one, and tells which one failed', async () => {
    renderContactsApp({
      providers: [CONTACT_PROVIDER, { ...GOOGLE_PROVIDER, available: false }],
      contacts: [GRACE],
    });

    const grace = await contactLink('Grace Hopper');
    expect(within(grace).queryByRole('img', { name: /^In / })).toBeNull();
    expect(
      screen.getByText('Google could not be reached: its contacts are missing.'),
    ).toBeDefined();
  });

  it('names no provider for one offering the account nothing now (turned off, not linked)', async () => {
    renderContactsApp({
      providers: [CONTACT_PROVIDER, { ...GOOGLE_PROVIDER, active: false }],
      contacts: [GRACE],
    });

    const grace = await contactLink('Grace Hopper');
    expect(within(grace).queryByRole('img', { name: /^In / })).toBeNull();
  });

  it('searches every provider once typing settles', async () => {
    const app = renderContactsApp({
      providers: [CONTACT_PROVIDER, GOOGLE_PROVIDER],
      contacts: [GRACE, ALAN],
    });
    await contactLink('Grace Hopper');

    fireEvent.change(screen.getByLabelText('Search contacts'), { target: { value: ' turing ' } });

    expect(await screen.findByText('1 result for “turing”')).toBeDefined();
    expect(screen.queryByRole('link', { name: /^Grace Hopper/ })).toBeNull();
    const searches = app
      .requests('GET', RELAYED_CREATIONS)
      .map(({ search }) => search.get('search'));
    expect(searches).toContain('turing');
  });

  it('shows an empty state when there is no contact', async () => {
    renderContactsApp();
    expect(await screen.findByText('Your address book is empty')).toBeDefined();
  });
});

describe('creating a contact', () => {
  it('offers the providers taking contacts, the first by default, and opens the contact', async () => {
    const app = renderContactsApp({
      providers: [
        CONTACT_PROVIDER,
        GOOGLE_PROVIDER,
        // Only shares contacts with the account: it can't take new ones.
        providerSummary('crm', 'CRM', { consented: false }),
        // Takes no new contacts.
        providerSummary('directory', 'Directory', { operations: ['list', 'read'] }),
        // A bridge turned off, or not linked: it stores nothing of the account's now.
        providerSummary('bridge', 'Bridge', { active: false }),
      ],
    });

    fireEvent.click(await screen.findByRole('button', { name: 'New contact' }));
    const dialog = await screen.findByRole('dialog');
    const select = within(dialog).getByLabelText('Save in');
    expect(select.textContent).toBe('Contacts');
    fireEvent.keyDown(select, { key: 'Enter' });
    const options = within(await screen.findByRole('menu')).getAllByRole('menuitemradio');
    expect(options.map((option) => option.textContent)).toEqual(['Contacts', 'Google']);
    fireEvent.click(options[1] as HTMLElement);

    fireEvent.change(within(dialog).getByLabelText('First name'), { target: { value: 'Ada' } });
    fireEvent.change(within(dialog).getByLabelText('Last name'), { target: { value: 'Lovelace' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create contact' }));

    const detail = await screen.findByRole('region', { name: 'Ada Lovelace' });
    expect(within(detail).getByText('Saved in Google')).toBeDefined();
    expect(within(detail).getByRole('link', { name: 'Open in Google' })).toBeDefined();
    const [creation] = app.requests('POST', RELAYED_CREATIONS);
    expect(creation?.path).toBe(`${RELAYED_CREATIONS}/google`);
    expect(creation?.body).toMatchObject({ firstName: 'Ada', lastName: 'Lovelace' });
  });

  it('creates at the only provider without asking, and requires a first name', async () => {
    const app = renderContactsApp();

    fireEvent.click(await screen.findByRole('button', { name: 'New contact' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).queryByText('Save in')).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create contact' }));
    expect(within(dialog).getByText('Enter a first name of at most 100 characters.')).toBeDefined();

    fireEvent.change(within(dialog).getByLabelText('First name'), { target: { value: 'Alan' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create contact' }));

    expect(await screen.findByRole('region', { name: 'Alan' })).toBeDefined();
    expect(app.requests('POST', RELAYED_CREATIONS)[0]?.path).toBe(`${RELAYED_CREATIONS}/contacts`);
  });

  it('offers no creation without a provider taking contacts, or without writing', async () => {
    renderContactsApp({ permissions: READ_ONLY, contacts: [GRACE] });
    await contactLink('Grace Hopper');
    expect(screen.queryByRole('button', { name: 'New contact' })).toBeNull();
    expect(screen.getByText('Read-only access')).toBeDefined();
  });
});

describe('a contact', () => {
  it('opens a contact of any provider from its URL, with a link to its provider', async () => {
    renderContactsApp({
      providers: [CONTACT_PROVIDER, GOOGLE_PROVIDER],
      contacts: [GRACE, ALAN],
      path: contactPagePath(ALAN),
    });

    const detail = await screen.findByRole('region', { name: 'Alan Turing' });
    expect(within(detail).getByRole('link', { name: 'Open in Google' }).getAttribute('href')).toBe(
      ALAN.url,
    );
    // Google keeps its own pictures: nothing to change here.
    expect(within(detail).queryByRole('button', { name: 'Change the picture' })).toBeNull();
    expect((await contactLink('Alan Turing')).getAttribute('aria-current')).toBe('page');
  });

  it('saves an edited field at the contact’s provider, sending the whole contact', async () => {
    const app = renderContactsApp({
      providers: [CONTACT_PROVIDER, GOOGLE_PROVIDER],
      contacts: [ALAN],
      path: contactPagePath(ALAN),
    });
    const detail = await screen.findByRole('region', { name: 'Alan Turing' });

    fireEvent.click(within(detail).getByRole('button', { name: 'Company Add a company' }));
    const input = within(detail).getByLabelText('Company');
    fireEvent.change(input, { target: { value: 'Bletchley Park' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(
      await within(detail).findByRole('button', { name: 'Company Bletchley Park' }),
    ).toBeDefined();
    const [patch] = app.requests('PATCH');
    expect(patch?.path).toBe(relayedContactPath(ALAN));
    expect(patch?.body).toMatchObject({
      firstName: 'Alan',
      lastName: 'Turing',
      company: 'Bletchley Park',
    });
  });

  it('adds several emails, each with its type, and stars the contact', async () => {
    const ada = contactEntity({ firstName: 'Ada', lastName: 'Lovelace', email: 'ada@home.test' });
    const app = renderContactsApp({ contacts: [ada], path: contactPagePath(ada) });
    const detail = await screen.findByRole('region', { name: 'Ada Lovelace' });
    // A provider of version 1's email is the first of the list.
    expect(within(detail).getByRole('button', { name: 'Other ada@home.test' })).toBeDefined();

    fireEvent.click(within(detail).getByRole('button', { name: 'Add an email' }));
    const input = await within(detail).findByLabelText('Home');
    fireEvent.change(input, { target: { value: 'ada@work.test' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(await within(detail).findByRole('button', { name: 'Home ada@work.test' })).toBeDefined();
    expect(app.requests('PATCH')[0]?.body).toMatchObject({
      emails: [
        { address: 'ada@home.test', type: 'other', label: null },
        { address: 'ada@work.test', type: 'home', label: null },
      ],
    });

    fireEvent.click(within(detail).getByRole('button', { name: 'Add to favorites' }));
    expect(
      await within(detail).findByRole('button', { name: 'Remove from favorites' }),
    ).toBeDefined();
    expect(app.requests('PATCH')[1]?.body).toMatchObject({ favorite: true });
  });

  it('keeps a contact shared to read only as it is, and says so', async () => {
    renderContactsApp({ contacts: [LINUS], path: contactPagePath(LINUS) });

    const detail = await screen.findByRole('region', { name: 'Linus' });
    expect(within(detail).getByText('Shared with you · Reader')).toBeDefined();
    expect(within(detail).queryByRole('button', { name: /^First name/ })).toBeNull();
    expect(within(detail).queryByRole('button', { name: 'Change the picture' })).toBeNull();
    // Nothing to do with it: no deletion, no move (it isn't the account's), no menu at all.
    expect(within(detail).queryByRole('button', { name: 'Actions for Linus' })).toBeNull();
  });

  it('deletes a contact after confirmation, its labels letting go of it', async () => {
    const app = renderContactsApp({
      providers: [CONTACT_PROVIDER, GOOGLE_PROVIDER],
      contacts: [GRACE, ALAN],
      labels: [WORK],
      path: contactPagePath(ALAN),
    });
    await screen.findByRole('region', { name: 'Alan Turing' });

    const menu = await openMenuOf('Alan Turing');
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/permanently deleted from Google/)).toBeDefined();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(app.router.state.location.pathname).toBe('/'));
    expect(app.requests('DELETE')[0]?.path).toBe(relayedContactPath(ALAN));
    expect(app.requests('POST', CONTACTS_API_PATHS.memberMove)[0]?.body).toEqual({
      from: { providerId: 'google', ownerId: ME, contactId: ALAN.id },
      to: null,
    });
  });

  it('moves a contact to another provider: its face and its labels follow it', async () => {
    const app = renderContactsApp({
      providers: [GOOGLE_PROVIDER, CONTACT_PROVIDER],
      contacts: [ALAN],
      labels: [WORK],
      path: contactPagePath(ALAN),
    });
    await screen.findByRole('region', { name: 'Alan Turing' });

    const menu = await openMenuOf('Alan Turing');
    fireEvent.keyDown(within(menu).getByRole('menuitem', { name: 'Move to' }), {
      key: 'ArrowRight',
    });
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Contacts' }));

    const detail = await screen.findByRole('region', { name: 'Alan Turing' });
    await waitFor(() => expect(within(detail).queryByText('Saved in Google')).toBeNull());
    const moved = app.state.contacts[0];
    expect(moved?.providerId).toBe('contacts');
    // Everything it holds goes with it, but its picture and provenance.
    const { avatar: _avatar, createdBy: _createdBy, ...fields } = ALAN.data;
    expect(app.requests('POST', RELAYED_CREATIONS)[0]?.body).toEqual(fields);
    const avatar = ALAN.data.avatar;
    expect(moved?.data.avatar).toEqual(avatar);
    expect(app.requests('DELETE')[0]?.path).toBe(relayedContactPath(ALAN));
    expect(app.state.labels[0]?.members).toEqual([
      { providerId: 'contacts', ownerId: ME, contactId: moved?.id },
    ]);
    expect(app.router.state.location.pathname).toBe(moved && contactPagePath(moved));
  });
});

describe('labels', () => {
  it('lists the labels in the sidebar; one shows its contacts, of any provider', async () => {
    renderContactsApp({
      providers: [CONTACT_PROVIDER, GOOGLE_PROVIDER],
      contacts: [GRACE, ALAN],
      labels: [WORK],
    });

    fireEvent.click(await screen.findByRole('link', { name: 'Work', description: '1 contact' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Work' })).toBeDefined();
    expect(await contactLink('Alan Turing')).toBeDefined();
    expect(screen.queryByRole('link', { name: /^Grace Hopper/ })).toBeNull();
  });

  it('creates a label from the sidebar, then opens it', async () => {
    const app = renderContactsApp({ contacts: [GRACE] });

    fireEvent.click(await screen.findByRole('button', { name: 'New label' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'Family' } });
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Red' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create label' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Family' })).toBeDefined();
    expect(screen.getByText('No one carries this label')).toBeDefined();
    expect(app.requests('POST', CONTACTS_API_PATHS.labels)[0]?.body).toEqual({
      name: 'Family',
      color: 'red',
    });
  });

  it('puts a contact under a label from its panel', async () => {
    const app = renderContactsApp({
      contacts: [GRACE],
      labels: [{ ...WORK, members: [] }],
      path: contactPagePath(GRACE),
    });
    const detail = await screen.findByRole('region', { name: 'Grace Hopper' });

    fireEvent.keyDown(within(detail).getByRole('button', { name: 'Edit labels' }), {
      key: 'Enter',
    });
    const work = await screen.findByRole('menuitemcheckbox', { name: 'Work' });
    fireEvent.click(work);
    // The menu stays open for more toggles, hiding the page from assistive technologies.
    await waitFor(() => expect(work.getAttribute('aria-checked')).toBe('true'));
    fireEvent.keyDown(work, { key: 'Escape' });

    expect(await within(detail).findByRole('list', { name: 'Labels' })).toBeDefined();
    expect(app.requests('PUT', CONTACTS_API_PATHS.memberLabels)[0]?.body).toEqual({
      member: { providerId: 'contacts', ownerId: ME, contactId: GRACE.id },
      labelIds: [WORK.id],
    });
  });

  it('changes or deletes a label from its menu', async () => {
    const app = renderContactsApp({ contacts: [GRACE], labels: [WORK] });

    fireEvent.contextMenu(await screen.findByRole('link', { name: 'Work' }));
    const menu = await screen.findByRole('menu', { name: 'Actions for the label Work' });
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete label' }));

    await waitFor(() => expect(screen.queryByRole('link', { name: 'Work' })).toBeNull());
    expect(app.requests('DELETE', CONTACTS_API_PATHS.labels)[0]?.path).toBe(
      fillPath(CONTACTS_API_PATHS.label, { labelId: WORK.id }),
    );
  });
});

describe('contact pictures', () => {
  // jsdom has no object URLs: the dialog previews the chosen photo with one.
  beforeAll(() => {
    URL.createObjectURL = () => 'blob:photo';
    URL.revokeObjectURL = () => {};
  });

  it('uploads a photo through the provider’s `photo` operation', async () => {
    const app = renderContactsApp({ contacts: [GRACE], path: contactPagePath(GRACE) });
    const detail = await screen.findByRole('region', { name: 'Grace Hopper' });

    fireEvent.click(within(detail).getByRole('button', { name: 'Change the picture' }));
    const dialog = await screen.findByRole('dialog', { name: 'Contact picture' });
    fireEvent.change(within(dialog).getByLabelText('Photo'), {
      target: { files: [new File(['png'], 'grace.png', { type: 'image/png' })] },
    });
    const save = within(dialog).getByRole('button', { name: 'Save' });
    await waitFor(() => expect(save.hasAttribute('disabled')).toBe(false));
    fireEvent.click(save);

    await waitFor(() => expect(app.requests('PUT')).toHaveLength(1));
    const [upload] = app.requests('PUT');
    expect(upload?.path).toBe(`${relayedContactPath(GRACE)}/operations/photo`);
    if (!(upload?.body instanceof FormData)) throw new Error('Expected a multipart upload.');
    expect(upload.body.get('file')).toMatchObject({ name: 'grace.png' });
  });
});
