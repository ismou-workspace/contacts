import { createTestNativeSession } from '@ismou-workspace/app-server/testing';
import { CONTACTS_API_PATHS } from '@ismou-workspace/contacts-contracts/api';
import { fillPath } from '@ismou-workspace/contracts';
import { describe, expect, it } from 'vitest';
import { phoneSyncs } from '../src/database/schema';
import { ADA, createContactsTest, GRACE } from './support/contacts-test-app';

const DAY_MS = 24 * 60 * 60 * 1000;
const path = (deviceId: string) => fillPath(CONTACTS_API_PATHS.phoneSync, { deviceId });
const report = {
  name: 'Pixel',
  state: 'on',
  count: 24,
  lastSyncAt: '2026-12-27T10:00:00+01:00',
  nextAttemptAt: null,
};

describe('phone synchronisations', () => {
  it('keeps the last report of each phone, until it forgets it or falls silent', async () => {
    const test = createContactsTest();
    const ada = test.signIn(ADA);
    const rows = () => test.database.select().from(phoneSyncs).all();

    expect((await test.send(ada, 'PUT', path('phone-1'), report)).status).toBe(204);
    await test.send(ada, 'PUT', path('phone-1'), { ...report, state: 'off' });
    await test.send(ada, 'PUT', path('phone-2'), report);
    await test.send(test.signIn(GRACE), 'PUT', path('phone-1'), report);
    expect(rows().map(({ accountId, deviceId, state }) => [accountId, deviceId, state])).toEqual([
      [ADA, 'phone-1', 'off'],
      [ADA, 'phone-2', 'on'],
      [GRACE, 'phone-1', 'on'],
    ]);

    expect((await test.send(ada, 'DELETE', path('phone-2'))).status).toBe(204);
    expect(rows()).toHaveLength(2);

    await test.app.purge(new Date(Date.now() + 89 * DAY_MS));
    expect(rows()).toHaveLength(2);
    await test.app.purge(new Date(Date.now() + 91 * DAY_MS));
    expect(rows()).toEqual([]);
  });

  it('takes a report from the phone’s own session, which sends no origin', async () => {
    const test = createContactsTest();
    const authorization = createTestNativeSession({
      database: test.database,
      config: test.config,
      account: {
        id: ADA,
        email: 'ada@example.com',
        name: 'Ada',
        avatar: { kind: 'generated', seed: ADA },
      },
      permissions: ['contacts.contact:read'],
    });
    const response = await test.send({ authorization }, 'PUT', path('phone-1'), report);
    expect(response.status).toBe(204);
  });

  it('refuses a badly formed report or device', async () => {
    const test = createContactsTest();
    const ada = test.signIn(ADA);
    expect((await test.send(ada, 'PUT', path('phone 1'), report)).status).toBe(400);
    expect((await test.send(ada, 'PUT', path('p'), { ...report, state: 'maybe' })).status).toBe(
      400,
    );
  });
});
