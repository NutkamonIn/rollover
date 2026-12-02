import type { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { ensureSchema, getDb, updateSettings } from '@/lib/db';
import type { Category, MonthlySaving, MyAccount, Transaction } from '@/lib/types';

export async function POST(req: NextRequest) {
  const denied = requireAuth(req);
  if (denied) return denied;

  await ensureSchema();
  let body: {
    settings?: Record<string, unknown>;
    categories?: Category[];
    myAccounts?: MyAccount[];
    monthlySavings?: MonthlySaving[];
    transactions?: Transaction[];
  };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'ไฟล์ JSON ไม่ถูกต้อง' }, { status: 400 });
  }

  const db = getDb();

  if (body.settings && typeof body.settings === 'object') {
    const updates: Record<string, string> = {};
    if (
      body.settings.rollover_mode === 'positive_only' ||
      body.settings.rollover_mode === 'allow_negative'
    ) {
      updates.rollover_mode = body.settings.rollover_mode;
    }
    if (body.settings.initial_balance !== undefined) {
      updates.initial_balance = String(Number(body.settings.initial_balance) || 0);
    }
    if (body.settings.initial_month !== undefined) {
      updates.initial_month = String(body.settings.initial_month ?? '');
    }
    if (body.settings.auto_save_slip !== undefined) {
      updates.auto_save_slip = body.settings.auto_save_slip ? 'true' : 'false';
    }
    await updateSettings(updates);
  }

  if (Array.isArray(body.categories)) {
    for (const c of body.categories) {
      if (!c.id || !c.name) continue;
      await db.execute({
        sql: `INSERT OR IGNORE INTO categories (id, name, type, icon, color, sort_order) VALUES (?, ?, ?, ?, ?, ?)`,
        args: [
          c.id,
          c.name,
          c.type === 'income' ? 'income' : 'expense',
          c.icon || '📦',
          c.color || '#64748b',
          Number(c.sort_order) || 99,
        ],
      });
    }
  }

  if (Array.isArray(body.myAccounts)) {
    for (const a of body.myAccounts) {
      if (!a.id) continue;
      await db.execute({
        sql: `INSERT OR IGNORE INTO my_accounts (id, label, account_name, account_number, bank_name, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
        args: [
          a.id,
          a.label || 'บัญชีหลัก',
          a.account_name || '',
          a.account_number || '',
          a.bank_name || '',
          a.created_at || new Date().toISOString(),
        ],
      });
    }
  }

  if (Array.isArray(body.monthlySavings)) {
    for (const s of body.monthlySavings) {
      if (!s.month) continue;
      await db.execute({
        sql: `INSERT INTO monthly_savings (month, amount, note, updated_at) VALUES (?, ?, ?, ?)
              ON CONFLICT(month) DO UPDATE SET amount = excluded.amount, note = excluded.note, updated_at = excluded.updated_at`,
        args: [s.month, Number(s.amount) || 0, s.note || '', s.updated_at || new Date().toISOString()],
      });
    }
  }

  let importedTx = 0;
  if (Array.isArray(body.transactions)) {
    for (const tx of body.transactions) {
      if (!tx.id || !tx.tx_date || !(Number(tx.amount) > 0)) continue;
      await db.execute({
        sql: `INSERT OR IGNORE INTO transactions (
          id, type, amount, category_id, tx_date, tx_time, note, counterparty, bank_name, slip_ref, source, needs_review, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          tx.id,
          tx.type === 'income' || tx.type === 'transfer' ? tx.type : 'expense',
          Number(tx.amount),
          tx.category_id ?? null,
          tx.tx_date,
          tx.tx_time ?? '',
          tx.note ?? '',
          tx.counterparty ?? '',
          tx.bank_name ?? '',
          tx.slip_ref ?? '',
          tx.source ?? 'import',
          tx.needs_review ? 1 : 0,
          tx.created_at || new Date().toISOString(),
          tx.updated_at || new Date().toISOString(),
        ],
      });
      importedTx++;
    }
  }

  return Response.json({ ok: true, importedTransactions: importedTx });
}
