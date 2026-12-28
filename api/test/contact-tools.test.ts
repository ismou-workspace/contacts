import { CONTACT_TYPE_ID, type Contact } from '@ismou-workspace/contacts-contracts';
import {
  APP_PROTOCOL_PATHS,
  fillPath,
  type ProviderEntityList,
  type ToolResult,
  type ToolUndo,
} from '@ismou-workspace/contracts';
import { describe, expect, it } from 'vitest';
import {
  ADA,
  type ContactsTest,
  createContactsTest,
  GRACE,
  json,
  PROVIDED_CONTACTS,
} from './support/contacts-test-app';

const toolPath = (tool: string) =>
  fillPath(APP_PROTOCOL_PATHS.providedTool, { type: CONTACT_TYPE_ID, tool });

/** A call of a tool as the core makes it, with the tool's permission. */
function call(
  test: ContactsTest,
  { tool, ...body }: ToolUndo,
  { ownerId = ADA, actorId }: { ownerId?: string; actorId?: string } = {},
) {
  const permission = `${CONTACT_TYPE_ID}:${tool === 'favorite' ? 'read' : 'write'}` as const;
  return test.provider('POST', toolPath(tool), { ownerId, actorId, permission, body });
}

async function run(test: ContactsTest, tool: ToolUndo, as?: Parameters<typeof call>[2]) {
  const response = await call(test, tool, as);
  expect(response.status).toBe(200);
  return json<ToolResult>(response);
}

const dataOf = (result: ToolResult) => result.entity?.data as Contact;

async function list(test: ContactsTest) {
  return (await json<ProviderEntityList>(test.provider('GET', PROVIDED_CONTACTS))).entities;
}

const addGrace = (test: ContactsTest) =>
  run(test, {
    tool: 'add',
    input: { firstName: 'Grace', phones: [{ number: '+1 555 0100', type: 'mobile' }] },
  });

describe('the tools of contacts', () => {
  it('adds a contact, and takes it back', async () => {
    const test = createContactsTest();
    const added = await addGrace(test);
    expect(dataOf(added)).toMatchObject({ fullName: 'Grace', lastName: '' });
    expect(added.undo).toEqual({ tool: 'remove', entity: added.entity?.id, input: {} });

    await run(test, added.undo as ToolUndo);
    expect(await list(test)).toEqual([]);
  });

  it('changes what is said only, and puts the old values back', async () => {
    const test = createContactsTest();
    const added = await addGrace(test);
    const id = added.entity?.id;

    const changed = await run(test, {
      tool: 'change',
      entity: id,
      input: { company: 'US Navy', phones: [] },
    });
    expect(dataOf(changed)).toMatchObject({ firstName: 'Grace', company: 'US Navy', phones: [] });

    const undone = await run(test, changed.undo as ToolUndo);
    expect(dataOf(undone)).toMatchObject({
      company: null,
      phones: [{ number: '+1 555 0100', type: 'mobile', label: null }],
    });
  });

  it('keeps the favourite of the account acting, and takes it back', async () => {
    const test = createContactsTest();
    const added = await addGrace(test);
    const asGrace = { actorId: GRACE };
    const starred = await run(
      test,
      { tool: 'favorite', entity: added.entity?.id, input: { favorite: true } },
      asGrace,
    );
    expect(dataOf(starred).favorite).toBe(true);
    expect(dataOf(await run(test, starred.undo as ToolUndo, asGrace)).favorite).toBe(false);
  });

  it('removes a contact, and puts it back', async () => {
    const test = createContactsTest();
    const added = await addGrace(test);
    const id = added.entity?.id;

    const removed = await run(test, { tool: 'remove', entity: id, input: {} });
    expect(removed.entity).toBeUndefined();
    expect(await list(test)).toEqual([]);
    expect((await call(test, { tool: 'change', entity: id, input: {} })).status).toBe(409);

    const restored = await run(test, removed.undo as ToolUndo);
    expect(restored.undo).toBeUndefined();
    expect((await list(test)).map((entity) => entity.id)).toEqual([id]);
  });

  it('says what is wrong with an input, and answers its owner only', async () => {
    const test = createContactsTest();
    expect((await call(test, { tool: 'add', input: { firstName: ' ' } })).status).toBe(422);
    const added = await addGrace(test);
    const stranger = await call(
      test,
      { tool: 'remove', entity: added.entity?.id, input: {} },
      { ownerId: GRACE },
    );
    expect(stranger.status).toBe(410);
  });
});
