// ============================================================
// Outbound media rules for the public API (v1).
//
// Types and size ceilings mirror what the inbox composer can send: the
// chat-media bucket's outbound MIME list (migration 023) and Meta's
// per-kind caps (MEDIA_MAX_BYTES_BY_KIND).
// ============================================================

import { randomUUID } from 'node:crypto';

import {
  buildMediaPath,
  MEDIA_MAX_BYTES_BY_KIND,
} from '@/lib/storage/upload-media';
import { badRequest, ApiError } from '@/lib/api/v1/respond';

export const API_MEDIA_BUCKET = 'chat-media' as const;

export type ApiMediaKind = keyof typeof MEDIA_MAX_BYTES_BY_KIND;

const MIME_TYPES: Record<string, { kind: ApiMediaKind; ext: string }> = {
  'image/png': { kind: 'image', ext: 'png' },
  'image/jpeg': { kind: 'image', ext: 'jpg' },
  'image/webp': { kind: 'image', ext: 'webp' },
  'video/mp4': { kind: 'video', ext: 'mp4' },
  'video/3gpp': { kind: 'video', ext: '3gp' },
  'application/pdf': { kind: 'document', ext: 'pdf' },
  'application/msword': { kind: 'document', ext: 'doc' },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': {
    kind: 'document',
    ext: 'docx',
  },
  'application/vnd.ms-excel': { kind: 'document', ext: 'xls' },
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
    kind: 'document',
    ext: 'xlsx',
  },
  'application/vnd.ms-powerpoint': { kind: 'document', ext: 'ppt' },
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': {
    kind: 'document',
    ext: 'pptx',
  },
  'text/plain': { kind: 'document', ext: 'txt' },
  'audio/ogg': { kind: 'audio', ext: 'ogg' },
  'audio/mpeg': { kind: 'audio', ext: 'mp3' },
  'audio/aac': { kind: 'audio', ext: 'aac' },
  'audio/mp4': { kind: 'audio', ext: 'm4a' },
  'audio/amr': { kind: 'audio', ext: 'amr' },
};

export interface PlannedUpload {
  kind: ApiMediaKind;
  contentType: string;
  filename: string;
  path: string;
}

/**
 * Validate an upload and pick its account-scoped storage path. The
 * extension comes from the MIME type, never from the caller's filename,
 * and a random folder keeps two same-named uploads apart.
 */
export function planMediaUpload(
  accountId: string,
  input: { filename: string; contentType: string; size: number }
): PlannedUpload {
  // "audio/ogg; codecs=opus" → "audio/ogg"
  const contentType = input.contentType.split(';')[0].trim().toLowerCase();
  const type = Object.hasOwn(MIME_TYPES, contentType)
    ? MIME_TYPES[contentType]
    : null;
  if (!type) {
    throw badRequest(
      `Unsupported media type '${contentType || 'unknown'}'. Supported: ${Object.keys(MIME_TYPES).join(', ')}`
    );
  }
  if (!Number.isInteger(input.size) || input.size <= 0) {
    throw badRequest('The file is empty or its size is invalid');
  }
  const max = MEDIA_MAX_BYTES_BY_KIND[type.kind];
  if (input.size > max) {
    throw new ApiError(
      'payload_too_large',
      `${type.kind} files may be at most ${max / 1024 / 1024} MB`,
      413
    );
  }

  const filename =
    input.filename.split(/[\\/]/).pop()?.trim() || `file.${type.ext}`;
  const base = filename.replace(/\.[^.]*$/, '') || 'file';
  return {
    kind: type.kind,
    contentType,
    filename,
    path: buildMediaPath(
      accountId,
      `${base}.${type.ext}`,
      Date.now(),
      randomUUID()
    ),
  };
}
