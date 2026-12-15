// ============================================================
// POST /api/v1/media — upload an attachment (scope: media:write)
//
// multipart/form-data with one `file` part. Returns the `/api/media/…`
// URL that POST /api/v1/messages accepts as `media_url`. Nothing is sent
// to a customer here.
//
// Hosts cap the request body (Vercel: 4.5 MB). For anything larger use
// POST /api/v1/media/upload-url, which hands out a direct upload link.
// ============================================================

import { requireApiKey } from '@/lib/auth/api-context';
import { ok, fail, toApiErrorResponse } from '@/lib/api/v1/respond';
import { API_MEDIA_BUCKET, planMediaUpload } from '@/lib/api/v1/media';
import { MEDIA_MAX_BYTES } from '@/lib/storage/upload-media';
import { mediaProxyUrl } from '@/lib/storage/media-ref';

/** Room for multipart boundaries and part headers around the file. */
const MULTIPART_OVERHEAD_BYTES = 64 * 1024;

export async function POST(request: Request) {
  try {
    const ctx = await requireApiKey(request, 'media:write');

    // Refuse an oversized body before buffering it.
    const declared = Number(request.headers.get('content-length'));
    if (declared > MEDIA_MAX_BYTES + MULTIPART_OVERHEAD_BYTES) {
      return fail('payload_too_large', 'Files may be at most 16 MB', 413);
    }

    const form = await request.formData().catch(() => null);
    const file = form?.get('file');
    if (!(file instanceof File)) {
      return fail(
        'bad_request',
        "Send multipart/form-data with the attachment in a 'file' part",
        400
      );
    }

    const plan = planMediaUpload(ctx.accountId, {
      filename: file.name,
      contentType: file.type,
      size: file.size,
    });

    const { error } = await ctx.supabase.storage
      .from(API_MEDIA_BUCKET)
      .upload(plan.path, file, {
        cacheControl: '3600',
        upsert: false,
        contentType: plan.contentType,
      });
    if (error) {
      console.error('[api/v1/media] upload error:', error);
      return fail('internal', 'Failed to store the file', 500);
    }

    return ok(
      {
        media_url: mediaProxyUrl(API_MEDIA_BUCKET, plan.path),
        type: plan.kind,
        content_type: plan.contentType,
        filename: plan.filename,
        size: file.size,
      },
      201
    );
  } catch (err) {
    return toApiErrorResponse(err);
  }
}
