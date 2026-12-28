import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { contact, label, personPath, renderContactsApp } from '../support/contacts-app';

const grace = contact({ favorite: true });
const family = label('Family', [grace]);
const app = (path: string) => renderContactsApp({ path, contacts: [grace], labels: [family] });

describe('every address', () => {
  it.each([
    ['/favourites', 'list', 'Favourites'],
    ['/all', 'button', 'Grace Hopper'],
    ['/labels', 'button', /^Family/],
    [`/labels/${family.id}`, 'heading', 'Family'],
    [personPath(grace), 'heading', 'Grace Hopper'],
    ['/new', 'heading', 'New contact'],
    ['/duplicates', 'heading', 'Duplicates'],
    ['/nowhere', 'button', 'Back to your contacts'],
  ] as const)('%s opens', async (path, role, name) => {
    app(path);
    expect(await screen.findAllByRole(role, { name })).not.toHaveLength(0);
  });

  it('goes to the favourites, or to everyone while there is none', async () => {
    const some = app('/');
    await screen.findByRole('list', { name: 'Favourites' });
    expect(some.router.state.location.pathname).toBe('/favourites');
  });

  it('goes to everyone without a favourite', async () => {
    const none = renderContactsApp({ path: '/', contacts: [contact()] });
    await screen.findByText('1 person');
    expect(none.router.state.location.pathname).toBe('/all');
  });
});
