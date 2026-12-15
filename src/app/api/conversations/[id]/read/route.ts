import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { isUuid } from '@/lib/api/v1/pagination';
import { markConversationRead } from '@/lib/conversations/mark-read';
import { getT } from '@/lib/i18n/translate';

const t = getT('Api');

/**
 * POST /api/conversations/{id}/read
 *
 * The inbox calls this when a chat with unread messages is opened.
 * Agents and up: a read-only viewer looking at a chat must not tell the
 * customer that someone has read it.
 */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { supabase, accountId } = await requireRole('agent');
    const { id } = await params;
    const readReceipt = isUuid(id)
      ? await markConversationRead(supabase, accountId, id)
      : null;
    if (!readReceipt) {
      return NextResponse.json(
        { error: t('common.conversationNotFound') },
        { status: 404 }
      );
    }
    return NextResponse.json({ success: true, read_receipt: readReceipt });
  } catch (error) {
    return toErrorResponse(error);
  }
}
