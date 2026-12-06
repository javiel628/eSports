import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { CONFIG } from '../config.ts';

const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/webp': '.webp',
};

const MAX_BYTES = 2 * 1024 * 1024; // 2MB

export function saveBase64ImageUpload(dataUrl: string, prefix = 'img'): string {
  if (typeof dataUrl !== 'string') {
    throw new Error('Invalid image payload.');
  }
  const match = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!match) {
    throw new Error('Only PNG, JPEG, or WebP images are permitted.');
  }
  const mime = match[1];
  const ext = ALLOWED_MIME_TO_EXT[mime];
  if (!ext) {
    throw new Error('Unsupported image format.');
  }
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > MAX_BYTES) {
    throw new Error('Image must be under 2 MB.');
  }

  fs.mkdirSync(CONFIG.UPLOADS_DIR, { recursive: true });
  const safeName = `${prefix}_${crypto.randomUUID()}${ext}`;
  const targetPath = path.resolve(CONFIG.UPLOADS_DIR, safeName);
  if (!targetPath.startsWith(CONFIG.UPLOADS_DIR + path.sep)) {
    throw new Error('Invalid upload path.');
  }
  fs.writeFileSync(targetPath, buffer);
  return `/api/uploads/${safeName}`;
}

export function resolveSafeUploadPath(filename: string): string | null {
  if (!/^[a-zA-Z0-9_-]+\.(png|jpg|webp)$/.test(filename)) {
    return null;
  }
  const resolved = path.resolve(CONFIG.UPLOADS_DIR, filename);
  if (!resolved.startsWith(CONFIG.UPLOADS_DIR + path.sep)) {
    return null;
  }
  return resolved;
}
