-- ============================================================
-- 070_note_author_and_reply_signature.sql
--
-- contact_notes.author_name: who wrote the note, as display text. Notes
-- created through the public API have no user of their own (user_id is
-- the account's audit user), so the caller supplies the name.
--
-- profiles.reply_signature_enabled: per-user switch for signing inbox
-- replies. Covered by the existing profiles_update policy (own row only).
--
-- Additive and idempotent: existing code keeps working with it applied.
-- ============================================================

ALTER TABLE public.contact_notes
  ADD COLUMN IF NOT EXISTS author_name TEXT;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS reply_signature_enabled BOOLEAN NOT NULL DEFAULT FALSE;

NOTIFY pgrst, 'reload schema';
