// Notes, members and conversation updates against a small in-memory
// PostgREST stand-in that really applies the `.eq()` filters, so a missing
// account filter shows up as a failing test.
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Row = Record<string, unknown>;

const ACCOUNT = 'aaaaaaaa-0000-4000-8000-000000000001';
const OTHER = 'bbbbbbbb-0000-4000-8000-000000000002';
const CONTACT = '11111111-0000-4000-8000-000000000001';
const FOREIGN_CONTACT = '22222222-0000-4000-8000-000000000002';
const CONVERSATION = '33333333-0000-4000-8000-000000000003';
const FOREIGN_CONVERSATION = '44444444-0000-4000-8000-000000000004';
const MEMBER = '55555555-0000-4000-8000-000000000005';
const STRANGER = '66666666-0000-4000-8000-000000000006';
const NOTE = '77777777-0000-4000-8000-000000000007';
const FOREIGN_NOTE = '88888888-0000-4000-8000-000000000008';

const state = vi.hoisted(() => ({
  tables: {} as Record<string, Record<string, unknown>[]>,
  scopes: [] as string[],
}));

function from(table: string) {
  const filters: [string, unknown][] = [];
  let op: 'select' | 'insert' | 'update' | 'delete' = 'select';
  let payload: Row = {};
  const run = () => {
    const rows = (state.tables[table] ??= []);
    if (op === 'insert') {
      const row = {
        id: '99999999-0000-4000-8000-000000000009',
        created_at: '2026-12-15T10:00:00+00:00',
        ...payload,
      };
      rows.push(row);
      return [row];
    }
    const hits = rows.filter((r) => filters.every(([k, v]) => r[k] === v));
    if (op === 'update') hits.forEach((r) => Object.assign(r, payload));
    if (op === 'delete') {
      state.tables[table] = rows.filter((r) => !hits.includes(r));
    }
    return hits;
  };
  const one = async () => ({ data: run()[0] ?? null, error: null });
  const builder: Record<string, unknown> = {
    select: () => builder,
    order: () => builder,
    limit: () => builder,
    eq: (k: string, v: unknown) => (filters.push([k, v]), builder),
    insert: (p: Row) => ((op = 'insert'), (payload = p), builder),
    update: (p: Row) => ((op = 'update'), (payload = p), builder),
    delete: () => ((op = 'delete'), builder),
    single: one,
    maybeSingle: one,
    then: (resolve: (v: unknown) => void) =>
      resolve({ data: run(), error: null }),
  };
  return builder;
}

vi.mock('@/lib/auth/api-context', () => ({
  requireApiKey: vi.fn(async (_request: Request, scope: string) => {
    state.scopes.push(scope);
    return { supabase: { from }, accountId: ACCOUNT };
  }),
}));

import { GET as listNotes, POST as addNote } from './contacts/[id]/notes/route';
import { DELETE as deleteNote } from './contacts/[id]/notes/[noteId]/route';
import { GET as listMembers } from './members/route';
import { PATCH as patchConversation } from './conversations/[id]/route';

const p = <T>(params: T) => ({ params: Promise.resolve(params) });
const req = (method: string, body?: unknown) =>
  new Request('https://x.test/api/v1', {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

beforeEach(() => {
  state.scopes = [];
  state.tables = {
    contacts: [
      { id: CONTACT, account_id: ACCOUNT },
      { id: FOREIGN_CONTACT, account_id: OTHER },
    ],
    whatsapp_config: [{ account_id: ACCOUNT, user_id: 'owner-1' }],
    contact_notes: [
      {
        id: NOTE,
        contact_id: CONTACT,
        account_id: ACCOUNT,
        note_text: 'Ruft zurück',
        author_name: 'Andi',
        created_at: '2026-12-14T10:00:00+00:00',
      },
      {
        id: FOREIGN_NOTE,
        contact_id: FOREIGN_CONTACT,
        account_id: OTHER,
        note_text: 'fremd',
        created_at: '2026-12-14T10:00:00+00:00',
      },
    ],
    profiles: [
      {
        user_id: MEMBER,
        account_id: ACCOUNT,
        full_name: 'Erika Mustermann',
        email: 'erika@example.com',
        account_role: 'agent',
      },
      { user_id: STRANGER, account_id: OTHER, full_name: 'Fremd' },
    ],
    conversations: [
      { id: CONVERSATION, account_id: ACCOUNT, status: 'open' },
      { id: FOREIGN_CONVERSATION, account_id: OTHER, status: 'open' },
    ],
  };
});

describe('contact notes', () => {
  it('lists notes with their author', async () => {
    const res = await listNotes(req('GET'), p({ id: CONTACT }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      data: [
        {
          id: NOTE,
          contact_id: CONTACT,
          text: 'Ruft zurück',
          author_name: 'Andi',
          created_at: '2026-12-14T10:00:00+00:00',
        },
      ],
      meta: { next_cursor: null },
    });
    expect(state.scopes).toEqual(['notes:read']);
  });

  it('adds a note to the table the inbox reads', async () => {
    const res = await addNote(
      req('POST', { text: ' Termin Freitag ', author_name: 'Andi' }),
      p({ id: CONTACT })
    );
    expect(res.status).toBe(201);
    expect(state.tables.contact_notes.at(-1)).toMatchObject({
      contact_id: CONTACT,
      account_id: ACCOUNT,
      user_id: 'owner-1',
      note_text: 'Termin Freitag',
      author_name: 'Andi',
    });
    expect(state.scopes).toEqual(['notes:write']);
  });

  it.each([
    { text: 'x' },
    { text: ' ', author_name: 'Andi' },
    { author_name: 'Andi' },
    { text: 'x'.repeat(5001), author_name: 'Andi' },
    { text: 'x', author_name: 'A'.repeat(81) },
    null,
  ])('rejects an incomplete or oversized note', async (body) => {
    const res = await addNote(req('POST', body), p({ id: CONTACT }));
    expect(res.status).toBe(400);
  });

  it("hides another account's contact and notes", async () => {
    const list = await listNotes(req('GET'), p({ id: FOREIGN_CONTACT }));
    const add = await addNote(
      req('POST', { text: 'x', author_name: 'Andi' }),
      p({ id: FOREIGN_CONTACT })
    );
    const del = await deleteNote(
      req('DELETE'),
      p({ id: FOREIGN_CONTACT, noteId: FOREIGN_NOTE })
    );
    expect([list.status, add.status, del.status]).toEqual([404, 404, 404]);
    expect(state.tables.contact_notes).toHaveLength(2);
  });

  it('deletes a note once', async () => {
    const params = { id: CONTACT, noteId: NOTE };
    expect((await deleteNote(req('DELETE'), p(params))).status).toBe(200);
    expect((await deleteNote(req('DELETE'), p(params))).status).toBe(404);
  });
});

describe('GET /api/v1/members', () => {
  it("returns only this account's members", async () => {
    const res = await listMembers(req('GET'));
    expect((await res.json()).data).toEqual([
      {
        id: MEMBER,
        name: 'Erika Mustermann',
        email: 'erika@example.com',
        role: 'agent',
      },
    ]);
    expect(state.scopes).toEqual(['members:read']);
  });
});

describe('PATCH /api/v1/conversations/{id}', () => {
  it('assigns a member and sets the status', async () => {
    const res = await patchConversation(
      req('PATCH', { assigned_agent_id: MEMBER, status: 'closed' }),
      p({ id: CONVERSATION })
    );
    expect(res.status).toBe(200);
    expect((await res.json()).data).toMatchObject({
      assigned_agent_id: MEMBER,
      status: 'closed',
    });
    expect(state.scopes).toEqual(['conversations:write']);
  });

  it('clears the assignment with null', async () => {
    state.tables.conversations[0].assigned_agent_id = MEMBER;
    await patchConversation(
      req('PATCH', { assigned_agent_id: null }),
      p({ id: CONVERSATION })
    );
    expect(state.tables.conversations[0]).toMatchObject({
      assigned_agent_id: null,
      status: 'open',
    });
  });

  it.each([
    {},
    null,
    { status: 'done' },
    { assigned_agent_id: 'abc' },
    { assigned_agent_id: STRANGER },
    { status: 'closed', assigned_agent_id: STRANGER },
  ])('rejects %j without changing anything', async (body) => {
    const before = structuredClone(state.tables.conversations);
    const res = await patchConversation(
      req('PATCH', body),
      p({ id: CONVERSATION })
    );
    expect(res.status).toBe(400);
    expect(state.tables.conversations).toEqual(before);
  });

  it("does not touch another account's conversation", async () => {
    const res = await patchConversation(
      req('PATCH', { status: 'closed' }),
      p({ id: FOREIGN_CONVERSATION })
    );
    expect(res.status).toBe(404);
    expect(state.tables.conversations[1].status).toBe('open');
  });
});
