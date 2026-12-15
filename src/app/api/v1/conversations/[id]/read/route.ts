// ============================================================
// POST /api/v1/conversations/{id}/read — mark a conversation as read
// and send the customer a read receipt (scope: conversations:write).
// No request body. Account-scoped: a foreign id → 404.
// ============================================================

import { requireApiKey } from '@/lib/auth/api-context';
import { ok, fail, toApiErrorResponse } from '@/lib/api/v1/respond';
import { isUuid } from '@/lib/api/v1/pagination';
import { markConversationRead } from '@/lib/conversations/mark-read';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireApiKey(request, 'conversations:write');
    const { id } = await params;
    if (!isUuid(id)) return fail('not_found', 'Conversation not found', 404);

    const readReceipt = await markConversationRead(
      ctx.supabase,
      ctx.accountId,
      id
    );
    if (!readReceipt) return fail('not_found', 'Conversation not found', 404);

    return ok({ id, unread_count: 0, read_receipt: readReceipt });
  } catch (err) {
    return toApiErrorResponse(err);
  }
}
