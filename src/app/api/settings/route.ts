import type { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { getSettings, updateSettings } from '@/lib/db';
import { isValidMonth } from '@/lib/rollover';

export async function GET(req: NextRequest) {
  const denied = requireAuth(req);
  if (denied) return denied;

  const settings = await getSettings();
  return Response.json({ settings });
}

export async function PATCH(req: NextRequest) {
  const denied = requireAuth(req);
  if (denied) return denied;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const updates: Record<string, string> = {};
  if (body.rollover_mode === 'positive_only' || body.rollover_mode === 'allow_negative') {
    updates.rollover_mode = body.rollover_mode;
  }
  if (body.initial_balance !== undefined) {
    const val = Number(body.initial_balance);
    if (Number.isFinite(val)) {
      updates.initial_balance = String(Math.round(val * 100) / 100);
    }
  }
  if (body.initial_month !== undefined) {
    const m = String(body.initial_month ?? '').trim();
    updates.initial_month = m === '' || isValidMonth(m) ? m : '';
  }
  if (body.auto_save_slip !== undefined) {
    updates.auto_save_slip = body.auto_save_slip ? 'true' : 'false';
  }

  const settings = await updateSettings(updates);
  return Response.json({ settings });
}
