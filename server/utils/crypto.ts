import crypto from 'node:crypto';
import { CONFIG } from '../config.ts';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function hashToken(token: string): string {
  return crypto
    .createHmac('sha256', CONFIG.SESSION_SECRET)
    .update(token)
    .digest('hex');
}

export function generateOtpCode(): string {
  const num = crypto.randomInt(100000, 999999);
  return String(num);
}

export function sanitizeText(value: unknown, maxLen = 500): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

export function normalizeWhatsappNumber(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[^\d+]/g, '').slice(0, 20);
}

export function isValidWhatsappNumber(value: string): boolean {
  return /^\+?[1-9]\d{7,15}$/.test(value);
}

export function whatsappDigits(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[^\d]/g, '').slice(0, 20);
}

export function whatsappNumberVariants(raw: unknown): string[] {
  const digits = whatsappDigits(raw);
  if (!digits) return [];
  const set = new Set<string>([digits]);
  // Handle Kenyan/East African local format e.g. 07XXXXXXXX or 01XXXXXXXX -> 2547XXXXXXXX / 2541XXXXXXXX
  if (digits.startsWith('0') && digits.length >= 9 && digits.length <= 11) {
    set.add(`254${digits.slice(1)}`);
  }
  return Array.from(set);
}

// Sliding-window rate limiter in memory
interface RateBucket {
  count: number;
  resetAt: number;
}
const rateBuckets = new Map<string, RateBucket>();

export function checkRateLimit(
  key: string,
  maxAttempts = 10,
  windowMs = 15 * 60 * 1000
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const current = rateBuckets.get(key);
  if (!current || current.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }
  if (current.count >= maxAttempts) {
    return {
      allowed: false,
      retryAfterSec: Math.ceil((current.resetAt - now) / 1000),
    };
  }
  current.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

export function clearRateLimit(key: string): void {
  rateBuckets.delete(key);
}
