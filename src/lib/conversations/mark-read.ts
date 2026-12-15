// ============================================================
// Mark a conversation as read: reset our unread counter and tell Meta,
// which is what turns the customer's ticks blue. Shared by the inbox
// (`/api/conversations/{id}/read`) and the public API.
// ============================================================

import type { SupabaseClient } from '@supabase/supabase-js';
import { decrypt } from '@/lib/whatsapp/encryption';
import { metaApiBase } from '@/lib/whatsapp/meta-version';

export type ReadReceiptResult =
  | 'sent'
  /** Switched off for the account (`whatsapp_config.send_read_receipts`). */
  | 'disabled'
  /** The customer has not written anything yet. */
  | 'no_message'
  /** Meta refused, or WhatsApp isn't configured. Details are in the log. */
  | 'failed';

/**
 * Returns null when the conversation isn't in the account. A failed
 * receipt never throws: the chat counts as read here either way.
 */
export async function markConversationRead(
  db: SupabaseClient,
  accountId: string,
  conversationId: string
): Promise<ReadReceiptResult | null> {
  const { data: conversation, error } = await db
    .from('conversations')
    .update({ unread_count: 0 })
    .eq('id', conversationId)
    .eq('account_id', accountId)
    .select('id')
    .maybeSingle();
  if (error) {
    throw new Error(`Failed to reset unread_count: ${error.message}`);
  }
  if (!conversation) return null;

  try {
    return await sendReadReceipt(db, accountId, conversationId);
  } catch (err) {
    console.warn(
      '[mark-read] read receipt failed:',
      err instanceof Error ? err.message : err
    );
    return 'failed';
  }
}

async function sendReadReceipt(
  db: SupabaseClient,
  accountId: string,
  conversationId: string
): Promise<ReadReceiptResult> {
  // `*` rather than naming the switch, so a database without migration
  // 071 behaves like the default (on) instead of failing the query.
  const { data: config, error: configError } = await db
    .from('whatsapp_config')
    .select('*')
    .eq('account_id', accountId)
    .maybeSingle();
  if (configError) throw new Error(configError.message);
  if (!config) throw new Error('WhatsApp is not configured');
  if (config.send_read_receipts === false) return 'disabled';

  // Read after the counter reset, so a message that arrived in between
  // is covered too. Meta marks everything before it as read as well.
  const { data: inbound, error: inboundError } = await db
    .from('messages')
    .select('message_id')
    .eq('conversation_id', conversationId)
    .eq('sender_type', 'customer')
    .not('message_id', 'is', null)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (inboundError) throw new Error(inboundError.message);
  if (!inbound) return 'no_message';

  const response = await fetch(
    `${metaApiBase()}/${config.phone_number_id}/messages`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${decrypt(config.access_token)}`,
      },
      // No `typing_indicator`: opening a chat doesn't mean a reply is coming.
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        status: 'read',
        message_id: inbound.message_id,
      }),
      signal: AbortSignal.timeout(10_000),
    }
  );
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(
      body?.error?.message ?? `Meta API error: ${response.status}`
    );
  }
  return 'sent';
}
