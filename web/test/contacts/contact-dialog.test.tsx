import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { contact, personPath, renderContactsApp } from '../support/contacts-app';

const firstName = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'First name' });

async function edit() {
  const grace = contact({ company: 'Navy' });
  const app = renderContactsApp({ path: personPath(grace), contacts: [grace] });
  fireEvent.keyDown(await screen.findByRole('button', { name: 'More actions' }), { key: 'Enter' });
  fireEvent.click(await screen.findByRole('menuitem', { name: /^Edit/ }));
  await screen.findByRole('dialog', { name: 'Edit contact' });
  return app;
}

describe('Edit contact', () => {
  it('sends only what changed', async () => {
    const { requests } = await edit();
    fireEvent.change(firstName(), { target: { value: 'Amazing' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(requests('PATCH')).toHaveLength(1));
    expect(requests('PATCH')[0]?.body).toEqual({ firstName: 'Amazing' });
  });

  it('asks before discarding changes', async () => {
    const { requests } = await edit();
    fireEvent.change(firstName(), { target: { value: 'Amazing' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(await screen.findByText('Discard your changes?')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }));
    expect(firstName().value).toBe('Amazing');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Discard' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(requests('PATCH')).toEqual([]);
  });
});
