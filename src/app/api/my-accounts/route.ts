import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { ensureSchema, getDb, listMyAccounts } from '@/lib/db';

export async function GET(req: NextRequest) {
  const denied = requireAuth(req);
  if (denied) return denied;

  const accounts = await listMyAccounts();
  return Response.json({ accounts });
}

export async function POST(req: NextRequest) {
  const denied = requireAuth(req);
  if (denied) return denied;

  await ensureSchema();
  let body: {
    label?: string;
    account_name?: string;
    account_number?: string;
    bank_name?: string;
  };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const label = String(body.label ?? '').trim() || 'บัญชีหลัก';
  const accountName = String(body.account_name ?? '').trim();
  const accountNumber = String(body.account_number ?? '').trim();
  const bankName = String(body.bank_name ?? '').trim();

  if (!accountName && !accountNumber) {
    return Response.json(
      { error: 'กรุณาระบุชื่อเจ้าของบัญชี หรือเลขบัญชี/พร้อมเพย์อย่างน้อย 1 อย่าง' },
      { status: 400 }
    );
  }

  const id = `acct_${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  const db = getDb();

  await db.execute({
    sql: `INSERT INTO my_accounts (id, label, account_name, account_number, bank_name, created_at)
          VALUES (?, ?, ?, ?, ?, ?)`,
    args: [id, label, accountName, accountNumber, bankName, now],
  });

  const accounts = await listMyAccounts();
  return Response.json({ accounts }, { status: 201 });
}
