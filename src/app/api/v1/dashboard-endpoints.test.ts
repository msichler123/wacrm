import { beforeEach, describe, expect, it, vi } from 'vitest';

// ---------------------------------------------------------------------------
// Notes, conversation updates, members and media — the v1 endpoints an
// external team dashboard writes through. The fake client records every
// query so the tests can assert tenancy filters, not just status codes.
// ---------------------------------------------------------------------------

interface Query {
  table: string;
  op: 'select' | 'insert' | 'update' | 'delete';
  payload?: Record<string, unknown>;
  eq: Record<string, unknown>;
}

const h = vi.hoisted(() => ({
  scopes: [] as string[],
  queries: [] as unknown[],
  respond: (() => ({ data: null, error: null })) as (q: never) => {
    data: unknown;
    error: unknown;
  },
  upload: vi.fn(),
  createSignedUploadUrl: vi.fn(),
}));

const ACCOUNT = 'aaaaaaaa-0000-4000-8000-000000000001';
const CONTACT = 'cccccccc-0000-4000-8000-000000000001';
const CONVERSATION = 'dddddddd-0000-4000-8000-000000000001';
const MEMBER = 'eeeeeeee-0000-4000-8000-000000000001';
const NOTE = 'ffffffff-0000-4000-8000-000000000001';

function fakeSupabase() {
  return {
    from(table: string) {
      const q: Query = { table, op: 'select', eq: {} };
      h.queries.push(q);
      const run = () => Promise.resolve(h.respond(q as never));
      const b: Record<string, unknown> = {};
      for (const m of ['select', 'or', 'order', 'limit', 'in']) b[m] = () => b;
      b.eq = (column: string, value: unknown) => {
        q.eq[column] = value;
        return b;
      };
      for (const op of ['insert', 'update', 'delete'] as const) {
        b[op] = (payload?: Record<string, unknown>) => {
          q.op = op;
          q.payload = payload;
          return b;
        };
      }
      b.single = run;
      b.maybeSingle = run;
      b.then = (ok: (v: unknown) => unknown, no: (e: unknown) => unknown) =>
        run().then(ok, no);
      return b;
    },
    storage: {
      from: (bucket: string) => ({
        upload: (...args: unknown[]) => h.upload(bucket, ...args),
        createSignedUploadUrl: (path: string) =>
          h.createSignedUploadUrl(bucket, path),
      }),
    },
  };
}

vi.mock('@/lib/auth/api-context', async () => {
  const { forbidden } = await import('@/lib/api/v1/respond');
  return {
    requireApiKey: vi.fn(async (_request: Request, scope: string) => {
      if (!h.scopes.includes(scope)) throw forbidden(`missing '${scope}'`);
      return { supabase: fakeSupabase(), accountId: ACCOUNT };
    }),
  };
});

import { GET as listNotes, POST as createNote } from './contacts/[id]/notes/route';
import { DELETE as deleteNote } from './contacts/[id]/notes/[noteId]/route';
import { PATCH as patchConversation } from './conversations/[id]/route';
import { POST as markRead } from './conversations/[id]/read/route';
import { GET as listMembers } from './members/route';
import { POST as uploadMedia } from './media/route';

const queries = () => h.queries as Query[];
const respond = (fn: (q: Query) => unknown) => {
  h.respond = ((q: Query) => ({ data: fn(q) ?? null, error: null })) as never;
};
const json = (method: string, body?: unknown) =>
  new Request('https://x.test/api/v1/resource', {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const at = <T extends object>(params: T) => ({ params: Promise.resolve(params) });

beforeEach(() => {
  h.queries.length = 0;
  h.scopes = ['notes:read', 'notes:write', 'conversations:write', 'messages:send'];
  respond(() => null);
  h.upload.mockResolvedValue({ error: null });
  h.createSignedUploadUrl.mockResolvedValue({
    data: { signedUrl: 'https://storage.test/upload?token=t' },
    error: null,
  });
});

describe('scopes', () => {
  it.each([
    ['notes:read', () => listNotes(json('GET'), at({ id: CONTACT }))],
    ['notes:write', () => createNote(json('POST', {}), at({ id: CONTACT }))],
    ['notes:write', () => deleteNote(json('DELETE'), at({ id: CONTACT, noteId: NOTE }))],
    ['conversations:write', () => patchConversation(json('PATCH', {}), at({ id: CONVERSATION }))],
    ['conversations:write', () => markRead(json('POST'), at({ id: CONVERSATION }))],
    ['conversations:write', () => listMembers(json('GET'))],
    ['messages:send', () => uploadMedia(json('POST', {}))],
  ])('needs %s', async (scope, call) => {
    h.scopes = h.scopes.filter((s) => s !== scope);
    expect((await call()).status).toBe(403);
    expect(queries()).toHaveLength(0);
  });
});

describe('contact notes', () => {
  const row = {
    id: NOTE,
    contact_id: CONTACT,
    user_id: MEMBER,
    note_text: 'Ruft morgen an',
    author_name: 'Andi',
    created_at: '2026-12-15T10:00:00Z',
  };

  it('lists notes and names wacrm authors from their profile', async () => {
    respond((q) => {
      if (q.table === 'contacts') return { id: CONTACT };
      if (q.table === 'contact_notes') {
        return [row, { ...row, id: CONTACT, author_name: null }];
      }
      return [{ user_id: MEMBER, full_name: 'Pier Beispiel' }];
    });
    const res = await listNotes(json('GET'), at({ id: CONTACT }));
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.data.map((n: { author_name: string }) => n.author_name)).toEqual([
      'Andi',
      'Pier Beispiel',
    ]);
    expect(body.data[0]).toEqual({
      id: NOTE,
      contact_id: CONTACT,
      text: 'Ruft morgen an',
      author_name: 'Andi',
      created_at: '2026-12-15T10:00:00Z',
    });
    for (const q of queries()) expect(q.eq.account_id).toBe(ACCOUNT);
  });

  it('creates a note with a free-text author', async () => {
    respond((q) => {
      if (q.table === 'contacts') return { id: CONTACT };
      if (q.table === 'whatsapp_config') return { user_id: MEMBER };
      return row;
    });
    const res = await createNote(
      json('POST', { text: '  Ruft morgen an ', author_name: ' Andi ' }),
      at({ id: CONTACT })
    );
    expect(res.status).toBe(201);
    expect(queries().find((q) => q.op === 'insert')?.payload).toEqual({
      contact_id: CONTACT,
      account_id: ACCOUNT,
      user_id: MEMBER,
      note_text: 'Ruft morgen an',
      author_name: 'Andi',
    });
  });

  it.each([
    [{ author_name: 'Andi' }],
    [{ text: 'x' }],
    [{ text: 'x', author_name: ' ' }],
    [{ text: 'x'.repeat(5001), author_name: 'Andi' }],
    [{ text: 'x', author_name: 'a'.repeat(121) }],
  ])('rejects an incomplete or oversized note (%#)', async (body) => {
    const res = await createNote(json('POST', body), at({ id: CONTACT }));
    expect(res.status).toBe(400);
    expect(queries()).toHaveLength(0);
  });

  it('404s for a contact outside the account and writes nothing', async () => {
    const res = await createNote(
      json('POST', { text: 'x', author_name: 'Andi' }),
      at({ id: CONTACT })
    );
    expect(res.status).toBe(404);
    expect(queries().some((q) => q.op === 'insert')).toBe(false);
  });

  it('deletes only within the account and contact', async () => {
    respond(() => ({ id: NOTE }));
    const res = await deleteNote(json('DELETE'), at({ id: CONTACT, noteId: NOTE }));
    expect(await res.json()).toEqual({ data: { id: NOTE, deleted: true } });
    expect(queries()[0]).toMatchObject({
      op: 'delete',
      eq: { id: NOTE, contact_id: CONTACT, account_id: ACCOUNT },
    });
  });

  it('404s when the note does not exist', async () => {
    const res = await deleteNote(json('DELETE'), at({ id: CONTACT, noteId: NOTE }));
    expect(res.status).toBe(404);
  });

  it('404s for malformed ids without querying', async () => {
    const all = await Promise.all([
      listNotes(json('GET'), at({ id: 'x' })),
      createNote(json('POST', {}), at({ id: 'x' })),
      deleteNote(json('DELETE'), at({ id: CONTACT, noteId: 'x' })),
      patchConversation(json('PATCH', {}), at({ id: 'x' })),
    ]);
    expect(all.map((r) => r.status)).toEqual([404, 404, 404, 404]);
    expect(queries()).toHaveLength(0);
  });
});

describe('PATCH conversations/{id}', () => {
  const conversation = {
    id: CONVERSATION,
    contact_id: CONTACT,
    status: 'closed',
    assigned_agent_id: MEMBER,
    created_at: 'a',
    updated_at: 'b',
  };
  const patch = (body: unknown) =>
    patchConversation(json('PATCH', body), at({ id: CONVERSATION }));
  const update = () => queries().find((q) => q.op === 'update');

  it('assigns a member and sets the status', async () => {
    respond((q) => (q.table === 'profiles' ? { user_id: MEMBER } : conversation));
    const res = await patch({ assigned_agent_id: MEMBER, status: 'closed' });
    expect(res.status).toBe(200);
    expect((await res.json()).data).toMatchObject({
      status: 'closed',
      assigned_agent_id: MEMBER,
    });
    expect(update()?.payload).toMatchObject({
      assigned_agent_id: MEMBER,
      status: 'closed',
    });
    expect(update()?.eq).toEqual({ id: CONVERSATION, account_id: ACCOUNT });
  });

  it('unassigns with null and leaves the status alone', async () => {
    respond(() => ({ ...conversation, assigned_agent_id: null }));
    expect((await patch({ assigned_agent_id: null })).status).toBe(200);
    expect(update()?.payload).toMatchObject({ assigned_agent_id: null });
    expect(update()?.payload).not.toHaveProperty('status');
  });

  it('rejects an assignee who is not a member', async () => {
    const res = await patch({ assigned_agent_id: MEMBER });
    expect(res.status).toBe(400);
    expect(update()).toBeUndefined();
  });

  it.each([[{}], [{ status: 'done' }], [{ assigned_agent_id: 'Andi' }], [[]]])(
    'rejects %j',
    async (body) => {
      expect((await patch(body)).status).toBe(400);
      expect(update()).toBeUndefined();
    }
  );

  it('404s when the conversation is not in the account', async () => {
    expect((await patch({ status: 'open' })).status).toBe(404);
  });
});

describe('POST conversations/{id}/read', () => {
  const read = (id: string) => markRead(json('POST'), at({ id }));

  it('resets the counter even when no receipt can be sent', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    respond((q) => (q.table === 'conversations' ? { id: CONVERSATION } : null));
    const res = await read(CONVERSATION);
    expect(res.status).toBe(200);
    expect((await res.json()).data).toEqual({
      id: CONVERSATION,
      unread_count: 0,
      read_receipt: 'failed',
    });
    expect(queries()[0]).toMatchObject({
      op: 'update',
      payload: { unread_count: 0 },
      eq: { id: CONVERSATION, account_id: ACCOUNT },
    });
  });

  it('404s for unknown and malformed ids', async () => {
    expect((await read(CONVERSATION)).status).toBe(404);
    expect((await read('x')).status).toBe(404);
  });
});

describe('GET members', () => {
  it('returns id, name and email of the account only', async () => {
    respond(() => [{ user_id: MEMBER, full_name: 'Andi', email: 'andi@x.test' }]);
    const res = await listMembers(json('GET'));
    expect((await res.json()).data).toEqual([
      { id: MEMBER, name: 'Andi', email: 'andi@x.test' },
    ]);
    expect(queries()[0].eq).toEqual({ account_id: ACCOUNT });
  });
});

describe('POST media', () => {
  const multipart = (file?: File) => {
    const form = new FormData();
    if (file) form.set('file', file);
    return uploadMedia(
      new Request('https://x.test/api/v1/media', { method: 'POST', body: form })
    );
  };
  const MEDIA_URL = new RegExp(
    `^/api/media/chat-media/account-${ACCOUNT}/\\d+-[0-9a-f]{8}-Rechnung_M_ller\\.pdf$`
  );

  it('stores a multipart file and returns a sendable URL', async () => {
    const res = await multipart(
      new File(['%PDF-1.7'], 'Rechnung Müller.pdf', { type: 'application/pdf' })
    );
    const { data } = await res.json();
    expect(res.status).toBe(201);
    expect(data).toMatchObject({
      type: 'document',
      filename: 'Rechnung Müller.pdf',
      content_type: 'application/pdf',
      size: 8,
    });
    expect(data.media_url).toMatch(MEDIA_URL);
    const [bucket, path, bytes, options] = h.upload.mock.calls[0];
    expect(bucket).toBe('chat-media');
    expect(`/api/media/chat-media/${path}`).toBe(data.media_url);
    expect(bytes).toHaveLength(8);
    expect(options).toMatchObject({ contentType: 'application/pdf', upsert: false });
  });

  it('keeps files with the same name apart', async () => {
    const photo = () => multipart(new File(['x'], 'image.jpg', { type: 'image/jpeg' }));
    const urls = await Promise.all(
      [photo(), photo(), photo()].map(async (r) => (await (await r).json()).data.media_url)
    );
    expect(new Set(urls).size).toBe(3);
  });

  it('takes the extension from the type, not the file name', async () => {
    const res = await multipart(new File(['x'], 'foto.html', { type: 'image/jpeg' }));
    expect((await res.json()).data.media_url).toMatch(/-foto\.jpg$/);
  });

  it('hands out a direct upload for JSON requests', async () => {
    const res = await uploadMedia(
      json('POST', {
        filename: 'Rechnung Müller.pdf',
        content_type: 'application/pdf',
        size: 100 * 1024 * 1024,
      })
    );
    const { data } = await res.json();
    expect(res.status).toBe(201);
    expect(data.media_url).toMatch(MEDIA_URL);
    expect(data.upload).toEqual({
      method: 'PUT',
      url: 'https://storage.test/upload?token=t',
      headers: { 'Content-Type': 'application/pdf' },
      expires_in: 7200,
    });
    expect(h.upload).not.toHaveBeenCalled();
  });

  it.each([
    ['text/html', 10, 415],
    ['image/gif', 10, 415],
    ['constructor', 10, 415],
    ['image/png', 6 * 1024 * 1024, 413],
    ['video/mp4', 17 * 1024 * 1024, 413],
    ['application/pdf', 101 * 1024 * 1024, 413],
    ['video/mp4', 0, 400],
  ])('rejects %s with %i bytes', async (content_type, size, status) => {
    const res = await uploadMedia(json('POST', { filename: 'f', content_type, size }));
    expect(res.status).toBe(status);
    expect(h.createSignedUploadUrl).not.toHaveBeenCalled();
  });

  it('rejects a form without a file, and other body types', async () => {
    expect((await multipart()).status).toBe(400);
    const raw = new Request('https://x.test/api/v1/media', { method: 'POST', body: 'x' });
    expect((await uploadMedia(raw)).status).toBe(400);
  });

  it('refuses an oversized body before reading it', async () => {
    const res = await uploadMedia(
      new Request('https://x.test/api/v1/media', {
        method: 'POST',
        headers: {
          'Content-Type': 'multipart/form-data; boundary=x',
          'Content-Length': String(101 * 1024 * 1024),
        },
        body: 'x',
      })
    );
    expect(res.status).toBe(413);
  });

  it('reports a storage failure as 500', async () => {
    h.upload.mockResolvedValue({ error: { message: 'down' } });
    const res = await multipart(new File(['x'], 'a.png', { type: 'image/png' }));
    expect(res.status).toBe(500);
  });
});
