import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';

const COOKIE_NAME = 'money_session';
const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 30; // 30 days

function getPin(): string {
  return (process.env.APP_PIN ?? '').trim();
}

function getSecret(): string {
  const explicit = (process.env.APP_SECRET ?? '').trim();
  if (explicit) return explicit;
  // Derive deterministic secret from APP_PIN so restarts keep sessions valid if APP_SECRET wasn't set
  const pin = getPin();
  return crypto.createHash('sha256').update(`money-rollover:${pin}`).digest('hex');
}

export function isAuthEnabled(): boolean {
  return getPin().length > 0;
}

export function verifyPin(inputPin: string): boolean {
  const configured = getPin();
  if (!configured) return true;
  const a = Buffer.from(configured, 'utf8');
  const b = Buffer.from(inputPin.trim(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function signToken(issuedAtSec: number): string {
  const payload = String(issuedAtSec);
  const sig = crypto
    .createHmac('sha256', getSecret())
    .update(payload)
    .digest('hex');
  return `${payload}.${sig}`;
}

function verifyToken(token: string | undefined): boolean {
  if (!token) return false;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return false;
  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  const issuedAtSec = Number(payload);
  if (!Number.isFinite(issuedAtSec)) return false;

  const ageSec = Math.floor(Date.now() / 1000) - issuedAtSec;
  if (ageSec < 0 || ageSec > SESSION_MAX_AGE_SEC) return false;

  const expected = crypto
    .createHmac('sha256', getSecret())
    .update(payload)
    .digest('hex');

  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function isAuthenticated(req: NextRequest): boolean {
  if (!isAuthEnabled()) return true;
  const token = req.cookies.get(COOKIE_NAME)?.value;
  return verifyToken(token);
}

export function requireAuth(req: NextRequest): Response | null {
  if (isAuthenticated(req)) return null;
  return Response.json(
    { error: 'Unauthorized: กรุณาใส่รหัส PIN ก่อนใช้งาน' },
    { status: 401 }
  );
}

export function buildSessionCookieHeader(): string {
  const value = signToken(Math.floor(Date.now() / 1000));
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `${COOKIE_NAME}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MAX_AGE_SEC}${secure}`;
}

export function buildClearSessionCookieHeader(): string {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

export function verifyShortcutToken(req: NextRequest): { ok: boolean; status: number; error?: string } {
  const expected = (process.env.SHORTCUT_TOKEN ?? '').trim();
  if (!expected) {
    return {
      ok: false,
      status: 503,
      error: 'ยังไม่ได้ตั้งค่า SHORTCUT_TOKEN ใน Environment Variables ของเซิร์ฟเวอร์',
    };
  }

  const authHeader = req.headers.get('authorization') ?? '';
  const bearer = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
  const altHeader = (req.headers.get('x-shortcut-token') ?? '').trim();
  const provided = bearer || altHeader;

  if (!provided) {
    return {
      ok: false,
      status: 401,
      error: 'ไม่พบ Token สำหรับ Apple Shortcut',
    };
  }

  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(provided, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return {
      ok: false,
      status: 401,
      error: 'SHORTCUT_TOKEN ไม่ถูกต้อง',
    };
  }

  return { ok: true, status: 200 };
}
