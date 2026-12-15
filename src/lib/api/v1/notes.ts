// Public API (v1) shape and input rules for contact notes.

import { badRequest } from '@/lib/api/v1/respond';

export const NOTE_SELECT = 'id, contact_id, note_text, author_name, created_at';
export const NOTE_TEXT_MAX = 5000;
export const NOTE_AUTHOR_MAX = 80;

export interface ApiNote {
  id: string;
  contact_id: string;
  text: string;
  author_name: string | null;
  created_at: string;
}

export function serializeNote(row: Record<string, unknown>): ApiNote {
  return {
    id: row.id as string,
    contact_id: row.contact_id as string,
    text: row.note_text as string,
    author_name: (row.author_name as string | null) ?? null,
    created_at: row.created_at as string,
  };
}

/** Validate a create body. Throws a 400 ApiError. */
export function parseNoteInput(body: unknown): {
  text: string;
  authorName: string;
} {
  const input = (body && typeof body === 'object' ? body : {}) as Record<
    string,
    unknown
  >;
  const text = typeof input.text === 'string' ? input.text.trim() : '';
  if (!text) throw badRequest("'text' is required");
  if (text.length > NOTE_TEXT_MAX) {
    throw badRequest(`'text' may be at most ${NOTE_TEXT_MAX} characters`);
  }
  // Required: the key itself says nothing about which person wrote it.
  const authorName =
    typeof input.author_name === 'string' ? input.author_name.trim() : '';
  if (!authorName) throw badRequest("'author_name' is required");
  if (authorName.length > NOTE_AUTHOR_MAX) {
    throw badRequest(
      `'author_name' may be at most ${NOTE_AUTHOR_MAX} characters`
    );
  }
  return { text, authorName };
}
