-- ============================================================
-- 070_note_author_and_message_signature
--
-- 1. contact_notes.author_name — who wrote a note that came in through
--    the public API. An API key has no user, so `user_id` (NOT NULL)
--    holds the account's audit user and the real author is free text.
--    NULL for notes written in wacrm itself, where `user_id` is the
--    author.
--
-- 2. profiles.message_signature_enabled — per-user switch: append
--    "– <first name>, Bosch Service Sichler" to replies that user sends
--    from the inbox. Off by default.
--
-- Additive and idempotent. Existing RLS policies and table grants cover
-- both columns: members read notes of their account, and a user can
-- update only their own profile row.
-- ============================================================

ALTER TABLE public.contact_notes
  ADD COLUMN IF NOT EXISTS author_name TEXT;

ALTER TABLE public.contact_notes
  DROP CONSTRAINT IF EXISTS contact_notes_author_name_length;
ALTER TABLE public.contact_notes
  ADD CONSTRAINT contact_notes_author_name_length
  CHECK (author_name IS NULL OR char_length(author_name) BETWEEN 1 AND 120);

COMMENT ON COLUMN public.contact_notes.author_name IS
  'Free-text author of a note created through the public API. NULL for '
  'notes written in wacrm, where user_id is the author.';

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS message_signature_enabled BOOLEAN NOT NULL DEFAULT FALSE;

COMMENT ON COLUMN public.profiles.message_signature_enabled IS
  'When true, replies this user sends from the inbox end with their '
  'signature (see src/lib/whatsapp/signature.ts).';
