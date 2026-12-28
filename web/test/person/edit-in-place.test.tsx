import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { contact, personPath, renderContactsApp } from '../support/contacts-app';

const tom = contact({ phones: [{ number: '06 00 00 00 51', type: 'mobile', label: null }] });
const phone = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Phone' });

async function editPhone() {
  const app = renderContactsApp({ path: personPath(tom), contacts: [{ ...tom }] });
  fireEvent.click(await screen.findByRole('button', { name: 'Edit: Phone (mobile)' }));
  return app;
}

describe('a line edited in place', () => {
  it('is left without saving', async () => {
    const { requests } = await editPhone();
    fireEvent.change(phone(), { target: { value: '06 99' } });
    fireEvent.keyDown(phone(), { key: 'Escape' });
    expect(screen.queryByRole('textbox', { name: 'Phone' })).toBeNull();
    expect(requests('PATCH')).toEqual([]);
  });

  it('keeps what is typed while the contact changes elsewhere', async () => {
    const { requests, state, queryClient } = await editPhone();
    fireEvent.change(phone(), { target: { value: '06 00 00 00 55' } });
    const [first] = state.contacts;
    if (!first) throw new Error('No contact.');
    state.contacts[0] = { ...first, data: { ...first.data, note: 'Written elsewhere.' } };
    await queryClient.invalidateQueries();
    expect(await screen.findByText('Written elsewhere.')).toBeDefined();
    expect(phone().value).toBe('06 00 00 00 55');
    fireEvent.keyDown(phone(), { key: 'Enter' });
    await waitFor(() => expect(requests('PATCH')).toHaveLength(1));
    expect(Object.keys(requests('PATCH')[0]?.body as object)).toEqual(['phones']);
  });
});
