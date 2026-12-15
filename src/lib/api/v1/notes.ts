// ============================================================
// Shared contact-note logic for the public API (v1) note endpoints.
//
// An API key has no user, so a note created here carries its author as
// free text (`contact_notes.author_name`, migration 070). Notes written
// in wacrm have no `author_name`; for those the author is the profile
// behind `user_id`.
// ============================================================

import type { SupabaseClient } from '@supabase/supabase-js';

export const NOTE_SELECT =
  'id, contact_id, user_id, note_text, author_name, created_at';

export const NOTE_TEXT_MAX = 5000;
/** Matches the CHECK constraint in migration 070. */
export const NOTE_AUTHOR_MAX = 120;

export interface NoteRow {
  id: string;
  contact_id: string;
  user_id: string;
  note_text: string;
  author_name: string | null;
  created_at: string;
}

export interface ApiNote {
  id: string;
  contact_id: string;
  text: string;
  author_name: string | null;
  created_at: string;
}

export function serializeNote(
  row: NoteRow,
  profileNames: ReadonlyMap<string, string> = new Map()
): ApiNote {
  return {
    id: row.id,
    contact_id: row.contact_id,
    text: row.note_text,
    author_name: row.author_name ?? profileNames.get(row.user_id) ?? null,
    created_at: row.created_at,
  };
}

export async function contactExists(
  db: SupabaseClient,
  accountId: string,
  contactId: string
): Promise<boolean> {
  const { data, error } = await db
    .from('contacts')
    .select('id')
    .eq('id', contactId)
    .eq('account_id', accountId)
    .maybeSingle();
  if (error) throw error;
  return !!data;
}

/** Names of the members behind notes that carry no `author_name`. */
export async function loadNoteAuthorNames(
  db: SupabaseClient,
  accountId: string,
  rows: readonly NoteRow[]
): Promise<Map<string, string>> {
  const userIds = [
    ...new Set(rows.filter((r) => !r.author_name).map((r) => r.user_id)),
  ];
  if (userIds.length === 0) return new Map();

  const { data, error } = await db
    .from('profiles')
    .select('user_id, full_name')
    .eq('account_id', accountId)
    .in('user_id', userIds);
  if (error) {
    // The notes themselves are still worth returning.
    console.error('[api/v1/notes] author lookup error:', error);
    return new Map();
  }
  return new Map(
    (data ?? [])
      .filter((p) => p.full_name)
      .map((p) => [p.user_id as string, p.full_name as string])
  );
}
