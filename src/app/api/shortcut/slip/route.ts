import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';
import { verifyShortcutToken } from '@/lib/auth';
import {
  ensureSchema,
  findDuplicateTransaction,
  getDb,
  listCategories,
  listMyAccounts,
  rowToTransaction,
} from '@/lib/db';
import { formatBaht } from '@/lib/format';
import { extractImageFromRequest } from '@/lib/request-image';
import { classifySlip } from '@/lib/slip-classifier';
import { matchCategoryId, parseThaiSlip } from '@/lib/slip-parser';
import { buildMonthSummaryPayload } from '@/lib/summary-service';

export async function POST(req: NextRequest) {
  const auth = verifyShortcutToken(req);
  if (!auth.ok) {
    return Response.json(
      { ok: false, status: 'unauthorized', message: auth.error },
      { status: auth.status }
    );
  }

  await ensureSchema();

  let imagePayload: { imageBase64: string; mimeType: string } | null = null;
  try {
    imagePayload = await extractImageFromRequest(req);
  } catch {
    return Response.json(
      { ok: false, status: 'bad_request', message: 'ไม่สามารถอ่านรูปภาพจาก Shortcut ได้' },
      { status: 400 }
    );
  }

  if (!imagePayload) {
    return Response.json(
      { ok: false, status: 'bad_request', message: 'ไม่พบไฟล์รูปสลิปที่ส่งมา' },
      { status: 400 }
    );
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
        status: 'not_a_slip',
        message: 'ไม่พบข้อมูลสลิปโอนเงินในรูปนี้',
      });
    }

    const duplicate = await findDuplicateTransaction({
      slipRef: parsed.referenceId,
      amount: parsed.amount,
      txDate: parsed.date,
      txTime: parsed.time,
    });

    if (duplicate) {
      return Response.json({
        ok: true,
        status: 'duplicate',
        message: `สลิปซ้ำ: ${formatBaht(duplicate.amount)} วันที่ ${duplicate.tx_date} ถูกบันทึกไว้แล้ว`,
        duplicate,
      });
    }

    const classification = classifySlip(parsed, myAccounts);
    const categoryId = matchCategoryId(
      parsed.suggestedCategoryName,
      classification.type,
      categories
    );
    const catName =
      categories.find((c) => c.id === categoryId)?.name ??
      (classification.type === 'transfer' ? 'โอนระหว่างบัญชี' : 'อื่นๆ');

    const noteParts = [classification.counterparty, parsed.memo].filter(Boolean);
    const note = noteParts.join(' • ');

    const db = getDb();
    const now = new Date().toISOString();
    const id = `tx_${crypto.randomUUID()}`;

    await db.execute({
      sql: `INSERT INTO transactions (
        id, type, amount, category_id, tx_date, tx_time, note, counterparty, bank_name, slip_ref, source, needs_review, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'shortcut', ?, ?, ?)`,
      args: [
        id,
        classification.type,
        parsed.amount,
        categoryId,
        parsed.date,
        parsed.time,
        note,
        classification.counterparty,
        classification.bankName,
        parsed.referenceId,
        classification.needsReview ? 1 : 0,
        now,
        now,
      ],
    });

    const createdRes = await db.execute({
      sql: `SELECT * FROM transactions WHERE id = ?`,
      args: [id],
    });
    const transaction = rowToTransaction(createdRes.rows[0]);

    const txMonth = parsed.date.slice(0, 7);
    const summaryPayload = await buildMonthSummaryPayload({ month: txMonth });
    const remaining = summaryPayload.summary.endingBalance;

    const typeLabel =
      classification.type === 'income'
        ? 'รายรับ'
        : classification.type === 'transfer'
        ? 'โอนระหว่างบัญชี'
        : 'รายจ่าย';

    const reviewHint = classification.needsReview ? ' (รอตรวจทานในแอป)' : '';
    const message = `บันทึกแล้ว: ${typeLabel} ${formatBaht(parsed.amount)} (${catName})${reviewHint} • คงเหลือเดือนนี้ ${formatBaht(remaining)}`;

    return Response.json({
      ok: true,
      status: 'saved',
      message,
      transaction,
      monthSummary: summaryPayload.summary,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการบันทึกสลิป';
    console.error('POST /api/shortcut/slip error:', err);
    return Response.json(
      { ok: false, status: 'error', message },
      { status: 500 }
    );
  }
}
