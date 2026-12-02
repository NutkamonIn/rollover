import type { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/auth';
import {
  getSettings,
  listAllTransactions,
  listCategories,
  listMonthlySavings,
  listMyAccounts,
} from '@/lib/db';

function csvEscape(val: string | number | null | undefined): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function GET(req: NextRequest) {
  const denied = requireAuth(req);
  if (denied) return denied;

  const { searchParams } = new URL(req.url);
  const format = searchParams.get('format') === 'csv' ? 'csv' : 'json';

  const [settings, categories, myAccounts, transactions, monthlySavings] =
    await Promise.all([
      getSettings(),
      listCategories(),
      listMyAccounts(),
      listAllTransactions(),
      listMonthlySavings(),
    ]);

  if (format === 'csv') {
    const catMap = new Map(categories.map((c) => [c.id, c.name]));
    const header = [
      'id',
      'tx_date',
      'tx_time',
      'type',
      'amount',
      'category',
      'counterparty',
      'bank_name',
      'note',
      'slip_ref',
      'source',
    ].join(',');

    const rows = transactions.map((tx) =>
      [
        csvEscape(tx.id),
        csvEscape(tx.tx_date),
        csvEscape(tx.tx_time),
        csvEscape(tx.type),
        csvEscape(tx.amount),
        csvEscape(tx.category_id ? catMap.get(tx.category_id) ?? '' : ''),
        csvEscape(tx.counterparty),
        csvEscape(tx.bank_name),
        csvEscape(tx.note),
        csvEscape(tx.slip_ref),
        csvEscape(tx.source),
      ].join(',')
    );

    const csv = '\uFEFF' + [header, ...rows].join('\n');
    return new Response(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="money-backup-${new Date().toISOString().slice(0, 10)}.csv"`,
      },
    });
  }

  const backup = {
    version: 1,
    exportedAt: new Date().toISOString(),
    settings,
    categories,
    myAccounts,
    monthlySavings,
    transactions,
  };

  return new Response(JSON.stringify(backup, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="money-backup-${new Date().toISOString().slice(0, 10)}.json"`,
    },
  });
}
