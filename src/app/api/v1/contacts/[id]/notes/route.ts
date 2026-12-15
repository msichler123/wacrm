// ============================================================
// GET  /api/v1/contacts/{id}/notes — list notes  (scope: notes:read)
// POST /api/v1/contacts/{id}/notes — add a note  (scope: notes:write)
//
// Account-scoped: a contact in another account → 404. POST takes
// `{ "text": "…", "author_name": "…" }`; the author is free text
// because an API key has no user of its own.
// ============================================================

import { requireApiKey } from '@/lib/auth/api-context';
import { ok, okList, fail, toApiErrorResponse } from '@/lib/api/v1/respond';
import {
  buildPage,
  isUuid,
  keysetFilter,
  parseListParams,
} from '@/lib/api/v1/pagination';
import { ContactError, resolveAuditUserId } from '@/lib/api/v1/contacts';
import {
  NOTE_AUTHOR_MAX,
  NOTE_SELECT,
  NOTE_TEXT_MAX,
  contactExists,
  loadNoteAuthorNames,
  serializeNote,
  type NoteRow,
} from '@/lib/api/v1/notes';

type Params = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Params) {
  try {
    const ctx = await requireApiKey(request, 'notes:read');
    const { id } = await params;
    if (!isUuid(id) || !(await contactExists(ctx.supabase, ctx.accountId, id))) {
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
    const after = keysetFilter(cursor);
    if (after) query = query.or(after);

    const { data, error } = await query;
    if (error) {
      console.error('[api/v1/notes] list error:', error);
      return fail('internal', 'Failed to list notes', 500);
    }

    const { items, nextCursor } = buildPage((data ?? []) as NoteRow[], limit);
    const names = await loadNoteAuthorNames(ctx.supabase, ctx.accountId, items);
    return okList(
      items.map((row) => serializeNote(row, names)),
      nextCursor
    );
  } catch (err) {
    return toApiErrorResponse(err);
  }
}

export async function POST(request: Request, { params }: Params) {
  try {
    const ctx = await requireApiKey(request, 'notes:write');
    const { id } = await params;
    if (!isUuid(id)) return fail('not_found', 'Contact not found', 404);

    const body = (await request.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    if (!body || typeof body !== 'object') {
      return fail('bad_request', 'Request body must be a JSON object', 400);
    }

    const text = typeof body.text === 'string' ? body.text.trim() : '';
    if (!text) return fail('bad_request', "'text' is required", 400);
    if (text.length > NOTE_TEXT_MAX) {
      return fail(
        'bad_request',
        `'text' must be at most ${NOTE_TEXT_MAX} characters`,
        400
      );
    }

    const authorName =
      typeof body.author_name === 'string' ? body.author_name.trim() : '';
    if (!authorName) {
      return fail('bad_request', "'author_name' is required", 400);
    }
    if (authorName.length > NOTE_AUTHOR_MAX) {
      return fail(
        'bad_request',
        `'author_name' must be at most ${NOTE_AUTHOR_MAX} characters`,
        400
      );
    }

    if (!(await contactExists(ctx.supabase, ctx.accountId, id))) {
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
    return ok(serializeNote(data as NoteRow), 201);
  } catch (err) {
    if (err instanceof ContactError) {
      return fail('internal', err.message, err.status);
    }
    return toApiErrorResponse(err);
  }
}
