import type { NextRequest } from 'next/server';

export async function extractImageFromRequest(req: NextRequest): Promise<{
  imageBase64: string;
  mimeType: string;
} | null> {
  const contentType = (req.headers.get('content-type') ?? '').toLowerCase();

  if (contentType.includes('multipart/form-data')) {
    const formData = await req.formData();
    let file: File | null = null;
    const named = formData.get('image') ?? formData.get('file') ?? formData.get('slip');
    if (named instanceof File) {
      file = named;
    } else {
      for (const value of formData.values()) {
        if (value instanceof File) {
          file = value;
          break;
        }
      }
    }
    if (!file || file.size === 0) return null;
    const arrayBuf = await file.arrayBuffer();
    return {
      imageBase64: Buffer.from(arrayBuf).toString('base64'),
      mimeType: file.type || 'image/jpeg',
    };
  }

  if (contentType.startsWith('image/')) {
    const arrayBuf = await req.arrayBuffer();
    if (arrayBuf.byteLength === 0) return null;
    return {
      imageBase64: Buffer.from(arrayBuf).toString('base64'),
      mimeType: contentType.split(';')[0],
    };
  }

  if (contentType.includes('application/json')) {
    const body = (await req.json()) as {
      imageBase64?: string;
      image?: string;
      mimeType?: string;
    };
    let raw = String(body.imageBase64 ?? body.image ?? '').trim();
    if (!raw) return null;
    let mimeType = String(body.mimeType ?? 'image/jpeg').trim();
    const dataUrlMatch = /^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/.exec(raw);
    if (dataUrlMatch) {
      mimeType = dataUrlMatch[1];
      raw = dataUrlMatch[2];
    }
    return { imageBase64: raw, mimeType };
  }

  // Fallback: raw binary body without explicit image/* header (sometimes happens from Shortcuts)
  const buf = await req.arrayBuffer();
  if (buf.byteLength > 0) {
    return {
      imageBase64: Buffer.from(buf).toString('base64'),
      mimeType: 'image/jpeg',
    };
  }

  return null;
}
