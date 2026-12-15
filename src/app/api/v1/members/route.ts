// ============================================================
// GET /api/v1/members — list the account's members (scope: members:read)
//
// `id` is the user id that PATCH /api/v1/conversations/{id} takes as
// `assigned_agent_id`.
// ============================================================

import { requireApiKey } from '@/lib/auth/api-context';
import { okList, fail, toApiErrorResponse } from '@/lib/api/v1/respond';

export async function GET(request: Request) {
  try {
    const ctx = await requireApiKey(request, 'members:read');

    const { data, error } = await ctx.supabase
      .from('profiles')
      .select('user_id, full_name, email, account_role')
      .eq('account_id', ctx.accountId)
      .order('created_at', { ascending: true });
    if (error) {
      console.error('[api/v1/members] list error:', error);
      return fail('internal', 'Failed to list members', 500);
    }

    // Small roster, returned whole like /api/v1/webhooks.
    return okList(
      (data ?? []).map((m) => ({
        id: m.user_id as string,
        name: (m.full_name as string | null) ?? '',
        email: (m.email as string | null) ?? null,
        role: m.account_role as string,
      })),
      null
    );
  } catch (err) {
    return toApiErrorResponse(err);
  }
}
