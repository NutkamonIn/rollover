import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/auth';
import {
  ensureSchema,
  findDuplicateTransaction,
  getDb,
  listCategories,
  listMyAccounts,
  rowToTransaction,
} from '@/lib/db';
import { extractImageFromRequest } from '@/lib/request-image';
import { classifySlip } from '@/lib/slip-classifier';
import { matchCategoryId, parseThaiSlip } from '@/lib/slip-parser';

export async function POST(req: NextRequest) {
  const denied = requireAuth(req);
  if (denied) return denied;

  await ensureSchema();

  let imagePayload: { imageBase64: string; mimeType: string } | null = null;
  let autoSave = false;
  try {
    const { searchParams } = new URL(req.url);
    autoSave = searchParams.get('autoSave') === 'true';
    imagePayload = await extractImageFromRequest(req);
  } catch {
    return Response.json({ error: 'ไม่สามารถอ่านรูปภาพที่ส่งมาได้' }, { status: 400 });
  }

  if (!imagePayload) {
    return Response.json({ error: 'กรุณาแนบรูปสลิป' }, { status: 400 });
  }

  try {
    const [categories, myAccounts] = await Promise.all([
      listCategories(),
      listMyAccounts(),
    ]);

    const parsed = await parseThaiSlip({
      imageBase64: imagePayload.imageBase64,
      mimeType: imagePayload.mimeType,
      categories,
    });

    if (!parsed.isSlip || parsed.amount <= 0) {
      return Response.json({
        ok: false,
        isSlip: false,
        error: 'ไม่พบข้อมูลสลิปโอนเงินในรูปภาพนี้',
        parsed,
      });
    }

    const classification = classifySlip(parsed, myAccounts);
    const categoryId = matchCategoryId(
      parsed.suggestedCategoryName,
      classification.type,
      categories
    );

    const duplicate = await findDuplicateTransaction({
      slipRef: parsed.referenceId,
      amount: parsed.amount,
      txDate: parsed.date,
      txTime: parsed.time,
    });

    const noteParts = [
      classification.counterparty,
      parsed.memo,
    ].filter(Boolean);
    const defaultNote = noteParts.join(' • ');

    let savedTransaction = null;
    if (autoSave && !duplicate && !classification.needsReview) {
      const db = getDb();
      const now = new Date().toISOString();
      const id = `tx_${crypto.randomUUID()}`;
      await db.execute({
        sql: `INSERT INTO transactions (
          id, type, amount, category_id, tx_date, tx_time, note, counterparty, bank_name, slip_ref, source, needs_review, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'slip', 0, ?, ?)`,
        args: [
          id,
          classification.type,
          parsed.amount,
          categoryId,
          parsed.date,
          parsed.time,
          defaultNote,
          classification.counterparty,
          classification.bankName,
          parsed.referenceId,
          now,
          now,
        ],
      });
      const created = await db.execute({
        sql: `SELECT * FROM transactions WHERE id = ?`,
        args: [id],
      });
      if (created.rows.length > 0) {
        savedTransaction = rowToTransaction(created.rows[0]);
      }
    }

    return Response.json({
      ok: true,
      isSlip: true,
      parsed,
      classification,
      suggestedCategoryId: categoryId,
      defaultNote,
      isDuplicate: Boolean(duplicate),
      duplicateTransaction: duplicate,
      savedTransaction,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการอ่านสลิป';
    console.error('POST /api/slips/parse error:', err);
    return Response.json({ error: message }, { status: 500 });
  }
}
