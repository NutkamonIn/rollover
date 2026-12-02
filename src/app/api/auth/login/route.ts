import type { NextRequest } from 'next/server';
import { buildSessionCookieHeader, isAuthEnabled, verifyPin } from '@/lib/auth';

export async function POST(req: NextRequest) {
  if (!isAuthEnabled()) {
    return Response.json({ ok: true });
  }

  let body: { pin?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const pin = String(body.pin ?? '');
  if (!verifyPin(pin)) {
    return Response.json({ error: 'รหัส PIN ไม่ถูกต้อง' }, { status: 401 });
  }

  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Set-Cookie': buildSessionCookieHeader(),
    },
  });
}
