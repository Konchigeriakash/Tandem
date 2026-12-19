import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { ALLOWED_ATTACHMENT_MIME_TYPES, MAX_ATTACHMENT_SIZE_BYTES } from '@tandem/shared';
import { env } from '../../config/env';
import { AppError } from '../../utils/AppError';

const uploadDirPath = path.resolve(process.cwd(), env.UPLOAD_DIR);

export function ensureUploadDir(): string {
  if (!fs.existsSync(uploadDirPath)) {
    fs.mkdirSync(uploadDirPath, { recursive: true });
  }
  return uploadDirPath;
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, ensureUploadDir());
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).replace(/[^a-zA-Z0-9.]/g, '').slice(0, 12);
    const unique = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;
    cb(null, unique);
  },
});

export const uploadMiddleware = multer({
  storage,
  limits: {
    fileSize: Math.min(env.MAX_ATTACHMENT_BYTES, MAX_ATTACHMENT_SIZE_BYTES),
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (
      !(ALLOWED_ATTACHMENT_MIME_TYPES as readonly string[]).includes(file.mimetype)
    ) {
      return cb(
        AppError.badRequest(
          `Unsupported file type "${file.mimetype}". Allowed: PNG, JPEG, WEBP, GIF, PDF, TXT, MD.`,
        ),
      );
    }
    cb(null, true);
  },
});

async function validateSignature(file: Express.Multer.File): Promise<void> {
  const bytes = await fs.promises.readFile(file.path);
  let valid = false;
  switch (file.mimetype) {
    case 'image/png': valid = bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])); break;
    case 'image/jpeg': valid = bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255])); break;
    case 'image/gif': valid = ['GIF87a', 'GIF89a'].includes(bytes.subarray(0, 6).toString()); break;
    case 'image/webp': valid = bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP'; break;
    case 'application/pdf': valid = bytes.subarray(0, 5).toString() === '%PDF-'; break;
    case 'text/plain':
    case 'text/markdown':
      try { new TextDecoder('utf-8', { fatal: true }).decode(bytes); valid = !bytes.includes(0); } catch { valid = false; }
      break;
  }
  if (!valid) {
    await fs.promises.unlink(file.path).catch(() => undefined);
    throw AppError.badRequest('File content does not match its declared type');
  }
}

export async function persistUploadedFile(file: Express.Multer.File): Promise<string> {
  await validateSignature(file);
  // If Cloudinary credentials are configured, upload to Cloudinary and remove local temp file
  if (env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET) {
    const timestamp = Math.floor(Date.now() / 1000);
    const signatureRaw = `timestamp=${timestamp}${env.CLOUDINARY_API_SECRET}`;
    const signature = crypto.createHash('sha1').update(signatureRaw).digest('hex');

    const fileBytes = await fs.promises.readFile(file.path);
    const form = new FormData();
    form.append('file', new Blob([fileBytes], { type: file.mimetype }), file.originalname);
    form.append('api_key', env.CLOUDINARY_API_KEY);
    form.append('timestamp', String(timestamp));
    form.append('signature', signature);

    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/auto/upload`,
      { method: 'POST', body: form },
    );

    await fs.promises.unlink(file.path).catch(() => undefined);

    if (!res.ok) {
      throw AppError.badRequest('Cloud upload failed');
    }
    const json = (await res.json()) as { secure_url?: string };
    if (!json.secure_url) {
      throw AppError.badRequest('Cloud upload did not return a URL');
    }
    return json.secure_url;
  }

  return `/uploads/${file.filename}`;
}
