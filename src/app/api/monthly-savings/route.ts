import type { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { ensureSchema, getDb } from '@/lib/db';
import { isValidMonth } from '@/lib/rollover';

export async function POST(req: NextRequest) {
  const denied = requireAuth(req);
  if (denied) return denied;

  await ensureSchema();
  let body: { month?: string; amount?: number; note?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const month = String(body.month ?? '').trim();
  if (!isValidMonth(month)) {
    return Response.json({ error: 'รูปแบบเดือนไม่ถูกต้อง (YYYY-MM)' }, { status: 400 });
  }

  const amount = Math.max(0, Math.round((Number(body.amount) || 0) * 100) / 100);
  const note = String(body.note ?? '').trim();
  const now = new Date().toISOString();
  const db = getDb();

  if (amount === 0 && !note) {
    await db.execute({
      sql: `DELETE FROM monthly_savings WHERE month = ?`,
      args: [month],
    });
    return Response.json({ saving: { month, amount: 0, note: '', updated_at: now } });
  }

  await db.execute({
    sql: `INSERT INTO monthly_savings (month, amount, note, updated_at)
          VALUES (?, ?, ?, ?)
          ON CONFLICT(month) DO UPDATE SET amount = excluded.amount, note = excluded.note, updated_at = excluded.updated_at`,
    args: [month, amount, note, now],
  });

  return Response.json({ saving: { month, amount, note, updated_at: now } });
}
