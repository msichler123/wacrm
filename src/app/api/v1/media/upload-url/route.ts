// ============================================================
// POST /api/v1/media/upload-url — direct upload link (scope: media:write)
//
// For files above the host's request-body cap. Body:
//   { "filename": "clip.mp4", "content_type": "video/mp4", "size": 9000000 }
//
// The caller then PUTs the raw bytes to `upload_url` with the same
// Content-Type and no API key; the signed link is the credential. The
// bucket enforces its own type list and 16 MB limit on that request.
// ============================================================

import { requireApiKey } from '@/lib/auth/api-context';
import { ok, fail, toApiErrorResponse } from '@/lib/api/v1/respond';
import { API_MEDIA_BUCKET, planMediaUpload } from '@/lib/api/v1/media';
import { mediaProxyUrl } from '@/lib/storage/media-ref';

export async function POST(request: Request) {
  try {
    const ctx = await requireApiKey(request, 'media:write');

    const body = (await request.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    if (
      !body ||
      typeof body.filename !== 'string' ||
      typeof body.content_type !== 'string' ||
      typeof body.size !== 'number'
    ) {
      return fail(
        'bad_request',
        "'filename' (string), 'content_type' (string) and 'size' (bytes) are required",
        400
      );
    }

    const plan = planMediaUpload(ctx.accountId, {
      filename: body.filename,
      contentType: body.content_type,
      size: body.size,
    });

    const { data, error } = await ctx.supabase.storage
      .from(API_MEDIA_BUCKET)
      .createSignedUploadUrl(plan.path);
    if (error || !data?.signedUrl) {
      console.error('[api/v1/media] signed upload error:', error);
      return fail('internal', 'Failed to create an upload link', 500);
    }

    return ok(
      {
        upload_url: data.signedUrl,
        media_url: mediaProxyUrl(API_MEDIA_BUCKET, plan.path),
        type: plan.kind,
        content_type: plan.contentType,
        filename: plan.filename,
      },
      201
    );
  } catch (err) {
    return toApiErrorResponse(err);
  }
}
