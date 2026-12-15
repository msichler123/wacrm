// ============================================================
// GET  /api/v1/contacts/{id}/notes — list notes (scope: notes:read)
// POST /api/v1/contacts/{id}/notes — add a note (scope: notes:write)
//
// Same `contact_notes` rows the inbox sidebar and contact detail show,
// so a note added here is visible to every member of the account.
// ============================================================

import { requireApiKey, type ApiKeyContext } from '@/lib/auth/api-context';
import { ok, okList, fail, toApiErrorResponse } from '@/lib/api/v1/respond';
import {
  buildPage,
  isUuid,
  keysetFilter,
  parseListParams,
} from '@/lib/api/v1/pagination';
import { getContactById, resolveAuditUserId } from '@/lib/api/v1/contacts';
import { NOTE_SELECT, parseNoteInput, serializeNote } from '@/lib/api/v1/notes';

type Params = { params: Promise<{ id: string }> };

async function contactExists(ctx: ApiKeyContext, id: string) {
  return (
    isUuid(id) && !!(await getContactById(ctx.supabase, ctx.accountId, id))
  );
}

export async function GET(request: Request, { params }: Params) {
  try {
    const ctx = await requireApiKey(request, 'notes:read');
    const { id } = await params;
    if (!(await contactExists(ctx, id))) {
      return fail('not_found', 'Contact not found', 404);
    }

    const { limit, cursor } = parseListParams(request);
    let query = ctx.supabase
      .from('contact_notes')
      .select(NOTE_SELECT)
      .eq('contact_id', id)
      .eq('account_id', ctx.accountId)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(limit + 1);
    const filter = keysetFilter(cursor);
    if (filter) query = query.or(filter);

    const { data, error } = await query;
    if (error) {
      console.error('[api/v1/notes] list error:', error);
      return fail('internal', 'Failed to list notes', 500);
    }
    const { items, nextCursor } = buildPage(data ?? [], limit);
    return okList(items.map(serializeNote), nextCursor);
  } catch (err) {
    return toApiErrorResponse(err);
  }
}

export async function POST(request: Request, { params }: Params) {
  try {
    const ctx = await requireApiKey(request, 'notes:write');
    const { id } = await params;
    const { text, authorName } = parseNoteInput(
      await request.json().catch(() => null)
    );
    if (!(await contactExists(ctx, id))) {
      return fail('not_found', 'Contact not found', 404);
    }

    const { data, error } = await ctx.supabase
      .from('contact_notes')
      .insert({
        contact_id: id,
        account_id: ctx.accountId,
        user_id: await resolveAuditUserId(ctx.supabase, ctx.accountId),
        note_text: text,
        author_name: authorName,
      })
      .select(NOTE_SELECT)
      .single();
    if (error || !data) {
      console.error('[api/v1/notes] create error:', error);
      return fail('internal', 'Failed to create note', 500);
    }
    return ok(serializeNote(data), 201);
  } catch (err) {
    return toApiErrorResponse(err);
  }
}
