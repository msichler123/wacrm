// ============================================================
// POST /api/v1/media — store a file to send with POST /api/v1/messages
// (scope: messages:send).
//
// Meta downloads media from a URL, which a caller inside a private
// network can't offer. This puts the file into the private `chat-media`
// bucket and returns the `/api/media/…` URL that `media_url` accepts.
//
// One file per request; callers sending several files upload them one
// after another. Two request forms:
//
//   multipart/form-data with a `file` part
//     → 201 { data: { media_url, type, filename, content_type, size } }
//
//   application/json { "filename", "content_type", "size" }
//     → 201 { data: { …same…, upload: { method, url, headers, expires_in } } }
//     The caller then PUTs the raw bytes to `upload.url`. Needed for
//     files over ~4.5 MB on Vercel, which rejects larger request bodies
//     before this route runs.
// ============================================================

import { requireApiKey } from '@/lib/auth/api-context';
import { ok, fail, toApiErrorResponse } from '@/lib/api/v1/respond';
import {
  API_MEDIA_BUCKET,
  API_MEDIA_MAX_BYTES,
  checkMediaUpload,
} from '@/lib/api/v1/media';
import { mediaProxyUrl } from '@/lib/storage/media-ref';

/** Room for multipart boundaries and part headers around the file. */
const MULTIPART_OVERHEAD_BYTES = 64 * 1024;

/** Supabase signed upload URLs are valid for two hours. */
const UPLOAD_URL_TTL_SECONDS = 2 * 60 * 60;

export async function POST(request: Request) {
  try {
    const ctx = await requireApiKey(request, 'messages:send');
    const contentType = request.headers.get('content-type')?.toLowerCase() ?? '';

    if (contentType.startsWith('application/json')) {
      const body = (await request.json().catch(() => null)) as Record<
        string,
        unknown
      > | null;
      if (!body || typeof body !== 'object') {
        return fail('bad_request', 'Request body must be a JSON object', 400);
      }
      const size = typeof body.size === 'number' ? body.size : 0;
      const check = checkMediaUpload(ctx.accountId, {
        filename: typeof body.filename === 'string' ? body.filename : '',
        contentType:
          typeof body.content_type === 'string' ? body.content_type : '',
        size,
      });
      if (!check.ok) return fail(check.code, check.message, check.status);

      const { data, error } = await ctx.supabase.storage
        .from(API_MEDIA_BUCKET)
        .createSignedUploadUrl(check.path);
      if (error || !data) {
        console.error('[api/v1/media] signed upload error:', error);
        return fail('internal', 'Failed to prepare the upload', 500);
      }

      return ok(
        {
          media_url: mediaProxyUrl(API_MEDIA_BUCKET, check.path),
          type: check.kind,
          filename: check.filename,
          content_type: check.contentType,
          size,
          upload: {
            method: 'PUT',
            url: data.signedUrl,
            headers: { 'Content-Type': check.contentType },
            expires_in: UPLOAD_URL_TTL_SECONDS,
          },
        },
        201
      );
    }

    if (!contentType.startsWith('multipart/form-data')) {
      return fail(
        'bad_request',
        'Send the file as multipart/form-data, or its details as JSON',
        400
      );
    }

    // Refuse an oversized body before buffering it.
    const declared = Number(request.headers.get('content-length'));
    if (declared > API_MEDIA_MAX_BYTES + MULTIPART_OVERHEAD_BYTES) {
      return fail('payload_too_large', 'The file may be at most 100 MB', 413);
    }

    const form = await request.formData().catch(() => null);
    const file = form?.get('file');
    if (!(file instanceof File)) {
      return fail('bad_request', "A 'file' part is required", 400);
    }

    const check = checkMediaUpload(ctx.accountId, {
      filename: file.name,
      contentType: file.type,
      size: file.size,
    });
    if (!check.ok) return fail(check.code, check.message, check.status);

    const { error } = await ctx.supabase.storage
      .from(API_MEDIA_BUCKET)
      .upload(check.path, new Uint8Array(await file.arrayBuffer()), {
        contentType: check.contentType,
        cacheControl: '3600',
        upsert: false,
      });
    if (error) {
      console.error('[api/v1/media] upload error:', error);
      return fail('internal', 'Failed to store the file', 500);
    }

    return ok(
      {
        media_url: mediaProxyUrl(API_MEDIA_BUCKET, check.path),
        type: check.kind,
        filename: check.filename,
        content_type: check.contentType,
        size: file.size,
      },
      201
    );
  } catch (err) {
    return toApiErrorResponse(err);
  }
}
