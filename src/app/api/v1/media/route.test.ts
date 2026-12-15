import { beforeEach, describe, expect, it, vi } from 'vitest';

const ACCOUNT = '3f2b8c1e-9a4d-4e2f-b6a1-0c9d8e7f6a5b';

const mocks = vi.hoisted(() => ({
  requireApiKey: vi.fn(),
  upload: vi.fn(),
  createSignedUploadUrl: vi.fn(),
  from: vi.fn(),
}));

vi.mock('@/lib/auth/api-context', () => ({
  requireApiKey: mocks.requireApiKey,
}));

import { parseMediaUrl } from '@/lib/storage/media-ref';
import { POST } from './route';
import { POST as POST_UPLOAD_URL } from './upload-url/route';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.upload.mockResolvedValue({ error: null });
  mocks.createSignedUploadUrl.mockResolvedValue({
    data: { signedUrl: 'https://storage.test/upload?token=t' },
    error: null,
  });
  mocks.from.mockReturnValue({
    upload: mocks.upload,
    createSignedUploadUrl: mocks.createSignedUploadUrl,
  });
  mocks.requireApiKey.mockResolvedValue({
    supabase: { storage: { from: mocks.from } },
    accountId: ACCOUNT,
  });
});

function uploadRequest(file?: File) {
  const form = new FormData();
  if (file) form.set('file', file);
  return new Request('https://x.test/api/v1/media', {
    method: 'POST',
    body: form,
  });
}

function urlRequest(body: unknown) {
  return new Request('https://x.test/api/v1/media/upload-url', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

describe('POST /api/v1/media', () => {
  it("stores the file in the account's folder and returns a sendable URL", async () => {
    const res = await POST(
      uploadRequest(new File(['abc'], 'Foto 1.JPG', { type: 'image/jpeg' }))
    );
    expect(res.status).toBe(201);
    const { data } = await res.json();
    expect(data).toMatchObject({
      type: 'image',
      content_type: 'image/jpeg',
      filename: 'Foto 1.JPG',
      size: 3,
    });
    expect(parseMediaUrl(data.media_url)?.owner).toEqual({
      kind: 'account',
      id: ACCOUNT,
    });
    expect(data.media_url).toMatch(/Foto_1\.jpg$/);
    expect(mocks.from).toHaveBeenCalledWith('chat-media');
    expect(mocks.requireApiKey).toHaveBeenCalledWith(
      expect.any(Request),
      'media:write'
    );
  });

  it('accepts a recorded voice note whose type carries a codec', async () => {
    const res = await POST(
      uploadRequest(
        new File(['abc'], 'voice.ogg', { type: 'audio/ogg; codecs=opus' })
      )
    );
    expect(res.status).toBe(201);
    expect((await res.json()).data.type).toBe('audio');
    expect(mocks.upload.mock.calls[0][2].contentType).toBe('audio/ogg');
  });

  it('ignores path parts and the extension in the filename', async () => {
    await POST(
      uploadRequest(
        new File(['abc'], '../../account-x/evil.html', {
          type: 'application/pdf',
        })
      )
    );
    const path = mocks.upload.mock.calls[0][0] as string;
    expect(path).toMatch(
      new RegExp(`^account-${ACCOUNT}/[0-9a-f-]{36}/\\d+-evil\\.pdf$`)
    );
  });

  it('rejects a type the inbox cannot send', async () => {
    const res = await POST(
      uploadRequest(new File(['<b>'], 'a.html', { type: 'text/html' }))
    );
    expect(res.status).toBe(400);
    expect(mocks.upload).not.toHaveBeenCalled();
  });

  it('rejects an image above 5 MB with 413', async () => {
    const res = await POST(
      uploadRequest(
        new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'a.png', {
          type: 'image/png',
        })
      )
    );
    expect(res.status).toBe(413);
    expect((await res.json()).error.code).toBe('payload_too_large');
  });

  it('rejects a request without a file', async () => {
    expect((await POST(uploadRequest())).status).toBe(400);
  });
});

describe('POST /api/v1/media/upload-url', () => {
  it("returns an upload link inside the account's folder", async () => {
    const res = await POST_UPLOAD_URL(
      urlRequest({
        filename: 'clip.mp4',
        content_type: 'video/mp4',
        size: 9_000_000,
      })
    );
    expect(res.status).toBe(201);
    const { data } = await res.json();
    expect(data.upload_url).toBe('https://storage.test/upload?token=t');
    expect(data.type).toBe('video');
    const path = mocks.createSignedUploadUrl.mock.calls[0][0];
    expect(parseMediaUrl(data.media_url)?.path).toBe(path);
    expect(path.startsWith(`account-${ACCOUNT}/`)).toBe(true);
  });

  it.each([
    [{}, 400],
    [{ filename: 'a.mp4', content_type: 'video/mp4', size: 0 }, 400],
    [{ filename: 'a.mp4', content_type: 'video/mp4', size: 17_000_000 }, 413],
    [{ filename: 'a', content_type: 'constructor', size: 5 }, 400],
  ])('rejects %j with %i', async (body, status) => {
    expect((await POST_UPLOAD_URL(urlRequest(body))).status).toBe(status);
    expect(mocks.createSignedUploadUrl).not.toHaveBeenCalled();
  });
});
