// ============================================================
// DELETE /api/v1/contacts/{id}/notes/{noteId} — remove a note
// (scope: notes:write). Scoped by account AND contact, so a note id
// that belongs elsewhere → 404 and nothing is touched.
// ============================================================

import { requireApiKey } from '@/lib/auth/api-context';
import { ok, fail, toApiErrorResponse } from '@/lib/api/v1/respond';
import { isUuid } from '@/lib/api/v1/pagination';

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; noteId: string }> }
) {
  try {
    const ctx = await requireApiKey(request, 'notes:write');
    const { id, noteId } = await params;
    if (!isUuid(id) || !isUuid(noteId)) {
      return fail('not_found', 'Note not found', 404);
    }

    const { data, error } = await ctx.supabase
      .from('contact_notes')
      .delete()
      .eq('id', noteId)
      .eq('contact_id', id)
      .eq('account_id', ctx.accountId)
      .select('id')
      .maybeSingle();

    if (error) {
      console.error('[api/v1/notes] delete error:', error);
      return fail('internal', 'Failed to delete note', 500);
    }
    if (!data) return fail('not_found', 'Note not found', 404);

    return ok({ id: data.id, deleted: true });
  } catch (err) {
    return toApiErrorResponse(err);
  }
}
