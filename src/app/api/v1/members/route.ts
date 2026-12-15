// ============================================================
// GET /api/v1/members — the account's team members
// (scope: conversations:write, since the list exists to pick an
// `assigned_agent_id` for PATCH /api/v1/conversations/{id}).
//
// `id` is the member's user id — the value `assigned_agent_id` takes.
// ============================================================

import { requireApiKey } from '@/lib/auth/api-context';
import { ok, fail, toApiErrorResponse } from '@/lib/api/v1/respond';

export async function GET(request: Request) {
  try {
    const ctx = await requireApiKey(request, 'conversations:write');

    const { data, error } = await ctx.supabase
      .from('profiles')
      .select('user_id, full_name, email')
      .eq('account_id', ctx.accountId)
      .order('full_name', { ascending: true });

    if (error) {
      console.error('[api/v1/members] list error:', error);
      return fail('internal', 'Failed to list members', 500);
    }

    return ok(
      (data ?? []).map((row) => ({
        id: row.user_id as string,
        name: (row.full_name as string | null) ?? null,
        email: (row.email as string | null) ?? null,
      }))
    );
  } catch (err) {
    return toApiErrorResponse(err);
  }
}
