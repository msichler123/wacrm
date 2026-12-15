// ============================================================
// GET   /api/v1/conversations/{id} — read one conversation
//                                    (scope: conversations:read)
// PATCH /api/v1/conversations/{id} — assign it / change its status
//                                    (scope: conversations:write)
// Account-scoped: a foreign id → 404.
// ============================================================

import { requireApiKey } from '@/lib/auth/api-context';
import { ok, fail, toApiErrorResponse } from '@/lib/api/v1/respond';
import { isUuid } from '@/lib/api/v1/pagination';
import {
  CONVERSATION_SELECT,
  normalizeConversation,
} from '@/lib/inbox/conversations';
import { serializeConversation } from '@/lib/api/v1/conversations';
import type { Conversation, ConversationStatus } from '@/types';

const STATUSES: readonly ConversationStatus[] = ['open', 'pending', 'closed'];

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireApiKey(request, 'conversations:read');
    const { id } = await params;
    if (!isUuid(id)) return fail('not_found', 'Conversation not found', 404);

    const { data, error } = await ctx.supabase
      .from('conversations')
      .select(CONVERSATION_SELECT)
      .eq('id', id)
      .eq('account_id', ctx.accountId)
      .maybeSingle();

    if (error) {
      console.error('[api/v1/conversations] read error:', error);
      return fail('internal', 'Failed to read conversation', 500);
    }
    if (!data) return fail('not_found', 'Conversation not found', 404);

    return ok(serializeConversation(normalizeConversation(data as Conversation)));
  } catch (err) {
    return toApiErrorResponse(err);
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireApiKey(request, 'conversations:write');
    const { id } = await params;
    if (!isUuid(id)) return fail('not_found', 'Conversation not found', 404);

    const body = (await request.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    if (!body || typeof body !== 'object') {
      return fail('bad_request', 'Request body must be a JSON object', 400);
    }

    const updates: {
      status?: ConversationStatus;
      assigned_agent_id?: string | null;
      updated_at?: string;
    } = {};

    if ('status' in body) {
      if (!STATUSES.includes(body.status as ConversationStatus)) {
        return fail(
          'bad_request',
          "'status' must be one of open, pending, closed",
          400
        );
      }
      updates.status = body.status as ConversationStatus;
    }

    if ('assigned_agent_id' in body) {
      const agentId = body.assigned_agent_id;
      if (agentId !== null && (typeof agentId !== 'string' || !isUuid(agentId))) {
        return fail(
          'bad_request',
          "'assigned_agent_id' must be a member id or null",
          400
        );
      }
      // The database silently keeps the old assignee when the new one is
      // not a member (migration 055). Check first so the caller hears it.
      if (agentId !== null) {
        const { data: member, error: memberError } = await ctx.supabase
          .from('profiles')
          .select('user_id')
          .eq('user_id', agentId)
          .eq('account_id', ctx.accountId)
          .maybeSingle();
        if (memberError) {
          console.error('[api/v1/conversations] member lookup error:', memberError);
          return fail('internal', 'Failed to update conversation', 500);
        }
        if (!member) {
          return fail(
            'bad_request',
            "'assigned_agent_id' is not a member of this account",
            400
          );
        }
      }
      updates.assigned_agent_id = agentId;
    }

    if (Object.keys(updates).length === 0) {
      return fail('bad_request', 'No updatable fields provided', 400);
    }
    updates.updated_at = new Date().toISOString();

    const { data, error } = await ctx.supabase
      .from('conversations')
      .update(updates)
      .eq('id', id)
      .eq('account_id', ctx.accountId)
      .select(CONVERSATION_SELECT)
      .maybeSingle();

    if (error) {
      console.error('[api/v1/conversations] update error:', error);
      return fail('internal', 'Failed to update conversation', 500);
    }
    if (!data) return fail('not_found', 'Conversation not found', 404);

    return ok(serializeConversation(normalizeConversation(data as Conversation)));
  } catch (err) {
    return toApiErrorResponse(err);
  }
}
