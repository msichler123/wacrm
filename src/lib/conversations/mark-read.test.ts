import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';

vi.mock('@/lib/whatsapp/encryption', () => ({ decrypt: () => 'token' }));

import { markConversationRead } from './mark-read';

interface Query {
  table: string;
  update?: unknown;
  eq: Record<string, unknown>;
}

let rows: Record<string, unknown>;
let queries: Query[];
const fetchMock = vi.fn();

const db = {
  from(table: string) {
    const q: Query = { table, eq: {} };
    queries.push(q);
    const b: Record<string, unknown> = {};
    for (const m of ['select', 'not', 'order', 'limit']) b[m] = () => b;
    b.update = (payload: unknown) => {
      q.update = payload;
      return b;
    };
    b.eq = (column: string, value: unknown) => {
      q.eq[column] = value;
      return b;
    };
    b.maybeSingle = async () => ({ data: rows[table] ?? null, error: null });
    return b;
  },
} as unknown as SupabaseClient;

const run = () => markConversationRead(db, 'acct-1', 'conv-1');

beforeEach(() => {
  queries = [];
  rows = {
    conversations: { id: 'conv-1' },
    whatsapp_config: { phone_number_id: 'PNID', access_token: 'enc' },
    messages: { message_id: 'wamid.last' },
  };
  fetchMock.mockReset().mockResolvedValue(Response.json({ success: true }));
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('markConversationRead', () => {
  it('resets the counter and reports the latest customer message as read', async () => {
    expect(await run()).toBe('sent');
    expect(queries[0]).toEqual({
      table: 'conversations',
      update: { unread_count: 0 },
      eq: { id: 'conv-1', account_id: 'acct-1' },
    });
    expect(queries.find((q) => q.table === 'messages')?.eq).toEqual({
      conversation_id: 'conv-1',
      sender_type: 'customer',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/PNID\/messages$/);
    expect(JSON.parse(init.body)).toEqual({
      messaging_product: 'whatsapp',
      status: 'read',
      message_id: 'wamid.last',
    });
  });

  it('only resets the counter when receipts are switched off', async () => {
    rows.whatsapp_config = {
      phone_number_id: 'PNID',
      access_token: 'enc',
      send_read_receipts: false,
    };
    expect(await run()).toBe('disabled');
    expect(queries[0].update).toEqual({ unread_count: 0 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('has nothing to report when the customer never wrote', async () => {
    delete rows.messages;
    expect(await run()).toBe('no_message');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not throw when Meta refuses', async () => {
    fetchMock.mockResolvedValue(
      Response.json({ error: { message: 'too old' } }, { status: 400 })
    );
    expect(await run()).toBe('failed');
  });

  it('does not contact Meta for a conversation of another account', async () => {
    delete rows.conversations;
    expect(await run()).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
