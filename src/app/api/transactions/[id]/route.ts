import type { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { ensureSchema, getDb, rowToTransaction } from '@/lib/db';
import { getBangkokToday } from '@/lib/format';
import { normalizeSlipDate, normalizeSlipTime } from '@/lib/slip-classifier';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = requireAuth(req);
  if (denied) return denied;

  await ensureSchema();
  const { id } = await context.params;
  const db = getDb();

  const existingRes = await db.execute({
    sql: `SELECT * FROM transactions WHERE id = ?`,
    args: [id],
  });
  if (existingRes.rows.length === 0) {
    return Response.json({ error: 'ไม่พบรายการที่ต้องการแก้ไข' }, { status: 404 });
  }
  const existing = rowToTransaction(existingRes.rows[0]);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const nextType =
    body.type !== undefined
      ? String(body.type)
      : existing.type;
  if (nextType !== 'income' && nextType !== 'expense' && nextType !== 'transfer') {
    return Response.json({ error: 'ประเภทรายการไม่ถูกต้อง' }, { status: 400 });
  }

  const nextAmount =
    body.amount !== undefined ? Number(body.amount) : existing.amount;
  if (!Number.isFinite(nextAmount) || nextAmount <= 0) {
    return Response.json({ error: 'จำนวนเงินต้องมากกว่า 0' }, { status: 400 });
  }

  const nextDate =
    body.tx_date !== undefined
      ? normalizeSlipDate(String(body.tx_date), existing.tx_date || getBangkokToday())
      : existing.tx_date;
  const nextTime =
    body.tx_time !== undefined
      ? normalizeSlipTime(String(body.tx_time))
      : existing.tx_time;
  const nextCategoryId =
    nextType === 'transfer'
      ? null
      : body.category_id !== undefined
      ? body.category_id
        ? String(body.category_id)
        : null
      : existing.category_id;
  const nextNote =
    body.note !== undefined ? String(body.note).trim() : existing.note;
  const nextCounterparty =
    body.counterparty !== undefined
      ? String(body.counterparty).trim()
      : existing.counterparty;
  const nextNeedsReview =
    body.needs_review !== undefined
      ? body.needs_review
        ? 1
        : 0
      : existing.needs_review;

  const now = new Date().toISOString();
  await db.execute({
    sql: `UPDATE transactions
          SET type = ?, amount = ?, category_id = ?, tx_date = ?, tx_time = ?, note = ?, counterparty = ?, needs_review = ?, updated_at = ?
          WHERE id = ?`,
    args: [
      nextType,
      Math.round(nextAmount * 100) / 100,
      nextCategoryId,
      nextDate,
      nextTime,
      nextNote,
      nextCounterparty,
      nextNeedsReview,
      now,
      id,
    ],
  });

  const updated = await db.execute({
    sql: `SELECT * FROM transactions WHERE id = ?`,
    args: [id],
  });

  return Response.json({ transaction: rowToTransaction(updated.rows[0]) });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = requireAuth(req);
  if (denied) return denied;

  await ensureSchema();
  const { id } = await context.params;
  const db = getDb();

  await db.execute({
    sql: `DELETE FROM transactions WHERE id = ?`,
    args: [id],
  });

  return Response.json({ ok: true });
}
