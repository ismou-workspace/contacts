import type { Label } from '@ismou-workspace/contacts-contracts/api';
import { act, cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { contactEntity } from '../../support/contact-fixtures';
import { contactPagePath, renderContactsApp } from '../../support/render-contacts-app';

const GRACE = contactEntity({ firstName: 'Grace', lastName: 'Hopper' });
const ALAN = contactEntity({ firstName: 'Alan', lastName: 'Turing' });

const WORK: Label = {
  id: '4e5f6a7b-8c9d-4e0f-a1b2-c3d4e5f6a7b8',
  name: 'Work',
  color: 'green',
  members: [{ providerId: ALAN.providerId, ownerId: ALAN.ownerId, contactId: ALAN.id }],
};

const refOf = ({ providerId, ownerId, id }: typeof GRACE) => ({ providerId, ownerId, id });

async function renderList(path = '/') {
  const app = renderContactsApp({ contacts: [GRACE, ALAN], labels: [WORK], path });
  const context = () => app.assistant().pageContext('Contacts');
  await waitFor(() => expect(context().entities).toHaveLength(2));
  await waitFor(() => expect(context().description).toContain('labels'));
  return { ...app, context };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('what Contacts tells the assistant', () => {
  it('names the list, its contacts and the labels', async () => {
    const { context } = await renderList();

    const page = context();
    expect(page.title).toBe('All contacts');
    expect(page.description).toBe(
      'Every contact the person reaches, at every provider, alphabetically. 2 contacts listed. The person\'s labels: "Work".',
    );
    expect(page.entities.map((entity) => [entity.title, entity.selected])).toEqual([
      ['Alan Turing', false],
      ['Grace Hopper', false],
    ]);
    expect(page.actions.map((action) => action.name)).toEqual(['open_contact', 'filter_by_label']);
  });

  it('opens a contact beside the list, and says it is open', async () => {
    const { assistant, context, router } = await renderList();

    await expect(
      assistant().runAction('open_contact', { ...refOf(GRACE), id: 'gone' }),
    ).rejects.toThrow('No such contact');
    await act(() => assistant().runAction('open_contact', refOf(GRACE)));

    expect(router.state.location.pathname).toBe(contactPagePath(GRACE));
    expect(await screen.findByRole('region', { name: 'Grace Hopper' })).toBeDefined();
    await waitFor(() =>
      expect(context().description).toContain('Open beside the list: "Grace Hopper".'),
    );
    expect(context().entities.find((entity) => entity.selected)?.title).toBe('Grace Hopper');
  });

  it('filters the list by a label, by its name or its id, and lists everyone again', async () => {
    const { assistant, context, router } = await renderList();
    const query = () => new URLSearchParams(router.state.location.search);

    await expect(assistant().runAction('filter_by_label', { label: 'Family' })).rejects.toThrow(
      'No label "Family".',
    );
    await act(() => assistant().runAction('filter_by_label', { label: 'work' }));
    expect(query().get('label')).toBe(WORK.id);
    await waitFor(() =>
      expect(context().entities.map((entity) => entity.title)).toEqual(['Alan Turing']),
    );
    expect(context().title).toBe('Work');

    await act(() => assistant().runAction('filter_by_label', { label: null }));
    expect(query().get('label')).toBeNull();
    await waitFor(() => expect(context().entities).toHaveLength(2));
  });
});
