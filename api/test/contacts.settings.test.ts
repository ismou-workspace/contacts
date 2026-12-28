import { checkSettings } from '@ismou-workspace/app-server/testing';
import { CONTACTS_API_PATHS, CONTACTS_TOPICS } from '@ismou-workspace/contacts-contracts/api';
import {
  APP_PROTOCOL_PATHS,
  fillPath,
  SETTINGS_CALL_PART,
  SETTINGS_PARAMS,
  SETTINGS_VOCABULARY,
  type SettingsPage,
  type SettingsResult,
  settingsFilePart,
} from '@ismou-workspace/contracts';
import { describe, expect, it, vi } from 'vitest';
import { createContactsSettings } from '../src/modules/settings/contacts.settings';
import { ADA, type ContactsTest, createContactsTest, json } from './support/contacts-test-app';

const path = (route: string, params: Record<string, string> = {}, locale = 'en') =>
  `${fillPath(route, { scope: 'account', ...params })}?${SETTINGS_PARAMS.locale}=${locale}&${SETTINGS_PARAMS.vocabulary}=${SETTINGS_VOCABULARY}`;

async function headers(test: ContactsTest) {
  return {
    authorization: `Bearer ${await test.core.settingsToken({ accountId: ADA, scope: 'account' })}`,
  };
}

async function page(test: ContactsTest, name: string, locale = 'en') {
  const address = path(APP_PROTOCOL_PATHS.settingsPage, { page: name }, locale);
  return json<SettingsPage>(test.app.request(address, { headers: await headers(test) }));
}

async function change(test: ContactsTest, values: Record<string, unknown>) {
  return test.app.request(path(APP_PROTOCOL_PATHS.settingsPage, { page: 'main' }), {
    method: 'PATCH',
    headers: { ...(await headers(test)), 'content-type': 'application/json' },
    body: JSON.stringify({ values }),
  });
}

async function act(
  test: ContactsTest,
  action: string,
  call: { input?: Record<string, unknown>; in?: { list: string; item: string } } = {},
  file?: string,
) {
  const form = new FormData();
  form.set(SETTINGS_CALL_PART, JSON.stringify({ input: {}, ...call }));
  if (file !== undefined) form.set(settingsFilePart('file'), new File([file], 'a.vcf'));
  return test.app.request(path(APP_PROTOCOL_PATHS.settingsAction, { action }), {
    method: 'POST',
    headers: await headers(test),
    body: form,
  });
}

const CARD = 'BEGIN:VCARD\r\nVERSION:3.0\r\nFN:Grace Hopper\r\nEND:VCARD';

const textsOf = (settings: SettingsPage) => JSON.stringify(settings.blocks);

describe('contacts settings', () => {
  it('saves how contacts are shown, and tells the pages', async () => {
    const test = createContactsTest();
    expect((await change(test, { 'sort-by': 'last-name', photos: false })).status).toBe(200);
    expect(await json(test.send(test.signIn(ADA), 'GET', CONTACTS_API_PATHS.preferences))).toEqual({
      sortBy: 'last-name',
      photosInLists: false,
    });
    await vi.waitFor(async () =>
      expect(await test.core.changes()).toContainEqual({
        kind: 'topic',
        accountId: ADA,
        topic: CONTACTS_TOPICS.preferences,
      }),
    );
    const overview = await test.app.request(path(APP_PROTOCOL_PATHS.settingsOverview), {
      headers: await headers(test),
    });
    expect(await overview.json()).toMatchObject({ summary: 'Sorted by last name' });
    expect((await change(test, { 'sort-by': 'age' })).status).toBe(422);
  });

  it('imports a file, with what takes it back, and says when it holds nothing', async () => {
    const test = createContactsTest();
    const imported = await json<SettingsResult>(act(test, 'import', {}, CARD));
    expect(imported.message).toBe('1 contact imported');
    const undo = imported.undo;
    if (!undo) throw new Error('Expected an undo.');
    expect((await act(test, undo.action, undo.call)).status).toBe(200);

    const nothing = await act(test, 'import', {}, 'nothing');
    expect(nothing.status).toBe(422);
    expect(await nothing.json()).toMatchObject({
      error: { fields: { file: 'No contacts found in this file.' } },
    });
  });

  it('downloads the contacts as a .vcf file', async () => {
    const test = createContactsTest();
    await act(test, 'import', {}, CARD);
    const response = await act(test, 'export');
    expect(response.headers.get('content-disposition')).toContain('Contacts.vcf');
    expect(await response.text()).toContain('FN:Grace Hopper');
  });

  it('shows how each phone synchronises, and forgets one', async () => {
    const test = createContactsTest();
    expect(textsOf(await page(test, 'android'))).toContain('Install the Ismou Contacts app');

    const ada = test.signIn(ADA);
    const report = (deviceId: string, name: string, state: string) =>
      test.send(ada, 'PUT', fillPath(CONTACTS_API_PATHS.phoneSync, { deviceId }), {
        name,
        state,
        count: 24,
        lastSyncAt: new Date(Date.now() - 10 * 60_000).toISOString(),
        nextAttemptAt: new Date(Date.now() + 60 * 60_000).toISOString(),
      });
    await report('one', 'Pixel', 'blocked');
    await report('two', 'Tablet', 'failed');

    const english = textsOf(await page(test, 'android'));
    expect(english).toContain('Last sync: 10 minutes ago, 24 contacts');
    expect(english).toContain('Android is blocking access to contacts');
    expect(english).toContain('Next attempt in 1 hour.');
    const french = textsOf(await page(test, 'android', 'fr'));
    expect(french).toContain('Dernière synchronisation : il y a 10 minutes');
    const overview = await test.app.request(path(APP_PROTOCOL_PATHS.settingsOverview), {
      headers: await headers(test),
    });
    expect(await overview.json()).toMatchObject({ attention: { label: 'To review' } });

    for (const item of ['one', 'two']) {
      await act(test, 'forget-phone', { in: { list: 'phones', item } });
    }
    expect(textsOf(await page(test, 'android'))).not.toContain('Pixel');
  });

  it('offers nothing no code answers for, in either language', async () => {
    const definition = createContactsSettings({
      preferences: { get: () => ({ sortBy: 'first-name', photosInLists: true }) },
      phones: { list: () => [] },
    } as unknown as Parameters<typeof createContactsSettings>[0]);
    for (const locale of ['en', 'fr'] as const) {
      const call = { accountId: ADA, locale, of: undefined, vocabulary: SETTINGS_VOCABULARY };
      await expect(checkSettings(definition, call)).resolves.toHaveLength(2);
    }
  });
});
