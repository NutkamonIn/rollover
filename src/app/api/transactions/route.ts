import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/auth';
import {
  ensureSchema,
  findDuplicateTransaction,
  getDb,
  rowToTransaction,
} from '@/lib/db';
import { getBangkokToday } from '@/lib/format';
import { isValidMonth } from '@/lib/rollover';
import { normalizeSlipDate, normalizeSlipTime } from '@/lib/slip-classifier';

export async function GET(req: NextRequest) {
  const denied = requireAuth(req);
  if (denied) return denied;

  await ensureSchema();
  const db = getDb();
  const { searchParams } = new URL(req.url);
  const month = searchParams.get('month');

  if (month && isValidMonth(month)) {
    const res = await db.execute({
      sql: `SELECT * FROM transactions WHERE tx_date LIKE ? ORDER BY tx_date DESC, tx_time DESC, created_at DESC`,
      args: [`${month}-%`],
    });
    return Response.json({ transactions: res.rows.map(rowToTransaction) });
  }

  const res = await db.execute(
    `SELECT * FROM transactions ORDER BY tx_date DESC, tx_time DESC, created_at DESC LIMIT 200`
  );
  return Response.json({ transactions: res.rows.map(rowToTransaction) });
}

export async function POST(req: NextRequest) {
  const denied = requireAuth(req);
  if (denied) return denied;

  await ensureSchema();
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const rawType = String(body.type ?? 'expense');
  if (rawType !== 'income' && rawType !== 'expense' && rawType !== 'transfer') {
    return Response.json({ error: 'ประเภทรายการไม่ถูกต้อง' }, { status: 400 });
  }

  const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return Response.json({ error: 'จำนวนเงินต้องมากกว่า 0' }, { status: 400 });
  }

  const txDate = normalizeSlipDate(
    body.tx_date ? String(body.tx_date) : null,
    getBangkokToday()
  );
  const txTime = normalizeSlipTime(body.tx_time ? String(body.tx_time) : '');
  const categoryId =
    rawType === 'transfer' || !body.category_id
      ? null
      : String(body.category_id).trim() || null;
  const note = String(body.note ?? '').trim();
  const counterparty = String(body.counterparty ?? '').trim();
  const bankName = String(body.bank_name ?? '').trim();
  const slipRef = String(body.slip_ref ?? '').trim();
  const rawSource = String(body.source ?? 'manual');
  const source =
    rawSource === 'slip' || rawSource === 'shortcut' || rawSource === 'import'
      ? rawSource
      : 'manual';
  const needsReview = body.needs_review ? 1 : 0;
  const skipDuplicateCheck = Boolean(body.skip_duplicate_check);

  if (!skipDuplicateCheck && (slipRef || txTime)) {
    const dup = await findDuplicateTransaction({
      slipRef,
      amount,
      txDate,
      txTime,
    });
    if (dup) {
      return Response.json(
        { error: 'พบรายการสลิปซ้ำในระบบแล้ว', duplicate: dup },
        { status: 409 }
      );
    }
  }

  const now = new Date().toISOString();
  const id = `tx_${crypto.randomUUID()}`;
  const db = getDb();

  await db.execute({
    sql: `INSERT INTO transactions (
      id, type, amount, category_id, tx_date, tx_time, note, counterparty, bank_name, slip_ref, source, needs_review, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      id,
      rawType,
      Math.round(amount * 100) / 100,
      categoryId,
      txDate,
      txTime,
      note,
      counterparty,
      bankName,
      slipRef,
      source,
      needsReview,
      now,
      now,
    ],
  });

  const created = await db.execute({
    sql: `SELECT * FROM transactions WHERE id = ?`,
    args: [id],
  });

  return Response.json(
    { transaction: rowToTransaction(created.rows[0]) },
    { status: 201 }
  );
}
