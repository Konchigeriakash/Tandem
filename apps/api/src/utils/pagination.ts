import { AppError } from './AppError';

export interface CursorPayload {
  v: string;
  id: string;
}

export function encodeCursor(payload: CursorPayload): string {
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

export function decodeCursor(cursor: string | undefined): CursorPayload | null {
  if (!cursor) return null;
  try {
    const raw = Buffer.from(cursor, 'base64url').toString('utf8');
    const parsed = JSON.parse(raw) as Partial<CursorPayload>;
    if (typeof parsed.v === 'string' && parsed.v.length <= 256 && typeof parsed.id === 'string' && /^[a-f\d]{24}$/i.test(parsed.id)) {
      return { v: parsed.v, id: parsed.id };
    }
    throw new Error('Invalid cursor shape');
  } catch {
    throw AppError.badRequest('Invalid pagination cursor', undefined, 'INVALID_CURSOR');
  }
}
