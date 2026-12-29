import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { contact, label, renderContactsApp } from '../support/contacts-app';

const type = (value: string) =>
  fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value } });

describe('Labels', () => {
  it('creates a label, refusing a name in use', async () => {
    const { state } = renderContactsApp({ path: '/labels', labels: [label('Family')] });
    fireEvent.click(await screen.findByRole('button', { name: /^New label/ }));
    type('family');
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    expect(await screen.findByText('This name is already in use.')).toBeDefined();
    type('School');
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    expect(await screen.findByText('“School” created')).toBeDefined();
    expect(state.labels.map((one) => one.name)).toEqual(['Family', 'School']);
  });

  it('offers Display, and the new label as a white button under the folders', async () => {
    renderContactsApp({ path: '/labels', labels: [label('Family')] });
    expect(await screen.findByRole('button', { name: 'Display' })).toBeDefined();
    const folder = await screen.findByRole('button', { name: /^Family/ });
    const add = screen.getByRole('button', { name: /^New label/ });
    expect(folder.compareDocumentPosition(add) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('deletes a label and gives it back to its contacts', async () => {
    const grace = contact();
    const family = label('Family', [grace]);
    const { state, router } = renderContactsApp({
      path: `/labels/${family.id}`,
      contacts: [grace],
      labels: [family],
    });
    await screen.findByRole('button', { name: /^Grace Hopper/ });
    fireEvent.keyDown(screen.getByRole('button', { name: 'More actions' }), { key: 'Enter' });
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Delete label' }));
    expect(
      await screen.findByText('Label “Family” deleted. Its contacts were kept.'),
    ).toBeDefined();
    expect(router.state.location.pathname).toBe('/labels');
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(state.labels[0]?.members).toHaveLength(1));
  });
});
