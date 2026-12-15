-- ============================================================
-- 071_read_receipts_and_document_size
--
-- 1. whatsapp_config.send_read_receipts — account-wide switch: tell
--    Meta a customer's message was read once someone opens the chat, so
--    the customer sees blue ticks. On by default. Migration 067 limits
--    authenticated users to named columns, so the new one needs its own
--    grant; RLS (017) still restricts the UPDATE to admins.
--
-- 2. The chat-media bucket accepts files up to 100 MB, Meta's cap for
--    documents. The app keeps the lower caps for images and video. The
--    project-wide upload limit in Supabase still applies on top and is
--    50 MB on the Free plan.
--
-- Additive and idempotent.
-- ============================================================

ALTER TABLE public.whatsapp_config
  ADD COLUMN IF NOT EXISTS send_read_receipts BOOLEAN NOT NULL DEFAULT TRUE;

COMMENT ON COLUMN public.whatsapp_config.send_read_receipts IS
  'When true, opening a chat reports the customer''s latest message as '
  'read to Meta (blue ticks). See src/lib/conversations/mark-read.ts.';

GRANT UPDATE (send_read_receipts) ON public.whatsapp_config TO authenticated;

UPDATE storage.buckets
SET file_size_limit = 104857600
WHERE id = 'chat-media';
