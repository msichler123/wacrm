// ============================================================
// Upload rules for `POST /api/v1/media`. Pure, no I/O.
//
// Only types WhatsApp accepts are allowed: the bucket would also take
// GIFs or QuickTime clips, but Meta rejects those after the send.
// ============================================================

import { extensionForMime, sanitizeFilename } from '@/lib/media/filename';
import {
  buildMediaPath,
  MEDIA_MAX_BYTES_BY_KIND,
} from '@/lib/storage/upload-media';

export const API_MEDIA_BUCKET = 'chat-media' as const;

export type ApiMediaKind = 'image' | 'video' | 'document';

const KIND_BY_MIME: Record<string, ApiMediaKind> = {
  'image/jpeg': 'image',
  'image/png': 'image',
  'video/mp4': 'video',
  'video/3gpp': 'video',
  'application/pdf': 'document',
};

/** Meta's caps. Documents need the bucket limit from migration 071. */
const MAX_BYTES_BY_KIND: Record<ApiMediaKind, number> = {
  image: MEDIA_MAX_BYTES_BY_KIND.image,
  video: MEDIA_MAX_BYTES_BY_KIND.video,
  document: 100 * 1024 * 1024,
};

export const API_MEDIA_MAX_BYTES = Math.max(...Object.values(MAX_BYTES_BY_KIND));

export type MediaCheck =
  | {
      ok: true;
      kind: ApiMediaKind;
      contentType: string;
      filename: string;
      path: string;
    }
  | { ok: false; code: string; message: string; status: number };

/** Validate an upload and derive its message type and storage path. */
export function checkMediaUpload(
  accountId: string,
  input: { filename: string; contentType: string; size: number }
): MediaCheck {
  const contentType = input.contentType.split(';')[0].trim().toLowerCase();
  const kind = Object.hasOwn(KIND_BY_MIME, contentType)
    ? KIND_BY_MIME[contentType]
    : undefined;
  if (!kind) {
    return {
      ok: false,
      code: 'unsupported_media_type',
      message: `Unsupported file type. Allowed: ${Object.keys(KIND_BY_MIME).join(', ')}`,
      status: 415,
    };
  }

  if (!Number.isInteger(input.size) || input.size <= 0) {
    return {
      ok: false,
      code: 'bad_request',
      message: 'The file is empty or its size is missing',
      status: 400,
    };
  }
  const maxBytes = MAX_BYTES_BY_KIND[kind];
  if (input.size > maxBytes) {
    return {
      ok: false,
      code: 'payload_too_large',
      message: `A ${kind} may be at most ${maxBytes / (1024 * 1024)} MB`,
      status: 413,
    };
  }

  // The extension follows the checked type, not the caller's file name.
  const ext = extensionForMime(contentType);
  const filename = sanitizeFilename(input.filename) || `${kind}.${ext}`;
  const stem = filename.replace(/\.[^.]+$/, '');
  // Several files uploaded at once can share a name and a millisecond
  // (phones name every photo "image.jpg"), so add a random part.
  const unique = crypto.randomUUID().slice(0, 8);
  return {
    ok: true,
    kind,
    contentType,
    filename,
    path: buildMediaPath(accountId, `${unique}-${stem}.${ext}`),
  };
}
