import fs from 'node:fs';
import path from 'node:path';
import { createClient, type Client, type InStatement } from '@libsql/client';
import type {
  AppSettings,
  Category,
  MonthlySaving,
  MyAccount,
  RolloverMode,
  Transaction,
} from './types';

let clientInstance: Client | null = null;
let schemaInitPromise: Promise<void> | null = null;

function resolveDatabaseConfig(): { url: string; authToken?: string } {
  const rawUrl = process.env.TURSO_DATABASE_URL?.trim();
  const authToken = process.env.TURSO_AUTH_TOKEN?.trim() || undefined;

  if (rawUrl) {
    return { url: rawUrl, authToken };
  }

  const dataDir = path.join(process.cwd(), 'data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  const dbPath = path.join(dataDir, 'money.db');
  return { url: `file:${dbPath}` };
}

export function getDb(): Client {
  if (!clientInstance) {
    const config = resolveDatabaseConfig();
    clientInstance = createClient(config);
  }
  return clientInstance;
}

const DEFAULT_CATEGORIES: Omit<Category, 'sort_order'>[] = [
  // Expense categories
  { id: 'cat_exp_food', name: 'อาหารและเครื่องดื่ม', type: 'expense', icon: '🍜', color: '#f97316' },
  { id: 'cat_exp_transport', name: 'เดินทาง', type: 'expense', icon: '🚆', color: '#0ea5e9' },
  { id: 'cat_exp_housing', name: 'ที่พัก/ค่าห้อง', type: 'expense', icon: '🏠', color: '#8b5cf6' },
  { id: 'cat_exp_shopping', name: 'ช้อปปิ้ง', type: 'expense', icon: '🛍️', color: '#ec4899' },
  { id: 'cat_exp_bills', name: 'บิล/ค่าน้ำไฟเน็ต', type: 'expense', icon: '💡', color: '#eab308' },
  { id: 'cat_exp_health', name: 'สุขภาพ', type: 'expense', icon: '💊', color: '#ef4444' },
  { id: 'cat_exp_fun', name: 'บันเทิง', type: 'expense', icon: '🎬', color: '#6366f1' },
  { id: 'cat_exp_other', name: 'อื่นๆ', type: 'expense', icon: '📦', color: '#64748b' },
  // Income categories
  { id: 'cat_inc_salary', name: 'เงินเดือน', type: 'income', icon: '💼', color: '#10b981' },
  { id: 'cat_inc_freelance', name: 'ฟรีแลนซ์/รายได้เสริม', type: 'income', icon: '💻', color: '#06b6d4' },
  { id: 'cat_inc_bonus', name: 'โบนัส/ของขวัญ', type: 'income', icon: '🎁', color: '#f59e0b' },
  { id: 'cat_inc_refund', name: 'เงินคืน/ดอกเบี้ย', type: 'income', icon: '📈', color: '#14b8a6' },
  { id: 'cat_inc_other', name: 'รายรับอื่นๆ', type: 'income', icon: '💰', color: '#22c55e' },
];

const DEFAULT_SETTINGS: Record<string, string> = {
  rollover_mode: 'positive_only',
  initial_balance: '0',
  initial_month: '',
  auto_save_slip: 'false',
};

export async function ensureSchema(): Promise<void> {
  if (!schemaInitPromise) {
    schemaInitPromise = initSchemaAndSeed().catch((err) => {
      schemaInitPromise = null;
      throw err;
    });
  }
  return schemaInitPromise;
}

async function initSchemaAndSeed(): Promise<void> {
  const db = getDb();

  const ddlStatements: InStatement[] = [
    `CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS my_accounts (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      account_name TEXT NOT NULL,
      account_number TEXT NOT NULL DEFAULT '',
      bank_name TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('income', 'expense')),
      icon TEXT NOT NULL,
      color TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL CHECK(type IN ('income', 'expense', 'transfer')),
      amount REAL NOT NULL,
      category_id TEXT,
      tx_date TEXT NOT NULL,
      tx_time TEXT NOT NULL DEFAULT '',
      note TEXT NOT NULL DEFAULT '',
      counterparty TEXT NOT NULL DEFAULT '',
      bank_name TEXT NOT NULL DEFAULT '',
      slip_ref TEXT NOT NULL DEFAULT '',
      source TEXT NOT NULL DEFAULT 'manual',
      needs_review INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions (tx_date)`,
    `CREATE INDEX IF NOT EXISTS idx_transactions_slip_ref ON transactions (slip_ref)`,
    `CREATE TABLE IF NOT EXISTS monthly_savings (
      month TEXT PRIMARY KEY,
      amount REAL NOT NULL DEFAULT 0,
      note TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    )`,
  ];

  for (const sql of ddlStatements) {
    await db.execute(sql);
  }

  // Seed default settings if absent
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    await db.execute({
      sql: `INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)`,
      args: [key, value],
    });
  }

  // Seed default categories if table is empty
  const catCountRes = await db.execute(`SELECT COUNT(*) AS cnt FROM categories`);
  const catCount = Number(catCountRes.rows[0]?.cnt ?? 0);
  if (catCount === 0) {
    for (let i = 0; i < DEFAULT_CATEGORIES.length; i++) {
      const cat = DEFAULT_CATEGORIES[i];
      await db.execute({
        sql: `INSERT OR IGNORE INTO categories (id, name, type, icon, color, sort_order) VALUES (?, ?, ?, ?, ?, ?)`,
        args: [cat.id, cat.name, cat.type, cat.icon, cat.color, i + 1],
      });
    }
  }
}

export async function getSettings(): Promise<AppSettings> {
  await ensureSchema();
  const db = getDb();
  const res = await db.execute(`SELECT key, value FROM settings`);
  const map = new Map<string, string>();
  for (const row of res.rows) {
    map.set(String(row.key), String(row.value));
  }

  const rawMode = map.get('rollover_mode');
  const rolloverMode: RolloverMode =
    rawMode === 'allow_negative' ? 'allow_negative' : 'positive_only';

  const initialBalance = Number(map.get('initial_balance') ?? '0');

  return {
    rollover_mode: rolloverMode,
    initial_balance: Number.isFinite(initialBalance) ? initialBalance : 0,
    initial_month: map.get('initial_month') ?? '',
    auto_save_slip: map.get('auto_save_slip') === 'true',
  };
}

export async function updateSettings(partial: Partial<Record<string, string>>): Promise<AppSettings> {
  await ensureSchema();
  const db = getDb();
  for (const [key, value] of Object.entries(partial)) {
    if (typeof value === 'string') {
      await db.execute({
        sql: `INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
        args: [key, value],
      });
    }
  }
  return getSettings();
}

export async function listCategories(): Promise<Category[]> {
  await ensureSchema();
  const db = getDb();
  const res = await db.execute(
    `SELECT id, name, type, icon, color, sort_order FROM categories ORDER BY type ASC, sort_order ASC, name ASC`
  );
  return res.rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    type: r.type === 'income' ? 'income' : 'expense',
    icon: String(r.icon),
    color: String(r.color),
    sort_order: Number(r.sort_order ?? 0),
  }));
}

export async function listMyAccounts(): Promise<MyAccount[]> {
  await ensureSchema();
  const db = getDb();
  const res = await db.execute(
    `SELECT id, label, account_name, account_number, bank_name, created_at FROM my_accounts ORDER BY created_at ASC`
  );
  return res.rows.map((r) => ({
    id: String(r.id),
    label: String(r.label),
    account_name: String(r.account_name),
    account_number: String(r.account_number ?? ''),
    bank_name: String(r.bank_name ?? ''),
    created_at: String(r.created_at),
  }));
}

export async function listAllTransactions(): Promise<Transaction[]> {
  await ensureSchema();
  const db = getDb();
  const res = await db.execute(
    `SELECT id, type, amount, category_id, tx_date, tx_time, note, counterparty, bank_name, slip_ref, source, needs_review, created_at, updated_at
     FROM transactions
     ORDER BY tx_date DESC, tx_time DESC, created_at DESC`
  );
  return res.rows.map(rowToTransaction);
}

export async function listMonthlySavings(): Promise<MonthlySaving[]> {
  await ensureSchema();
  const db = getDb();
  const res = await db.execute(
    `SELECT month, amount, note, updated_at FROM monthly_savings ORDER BY month ASC`
  );
  return res.rows.map((r) => ({
    month: String(r.month),
    amount: Number(r.amount ?? 0),
    note: String(r.note ?? ''),
    updated_at: String(r.updated_at),
  }));
}

export function rowToTransaction(r: Record<string, unknown>): Transaction {
  const rawType = String(r.type);
  const type = rawType === 'income' || rawType === 'transfer' ? rawType : 'expense';
  const rawSource = String(r.source ?? 'manual');
  const source =
    rawSource === 'slip' || rawSource === 'shortcut' || rawSource === 'import'
      ? rawSource
      : 'manual';
  return {
    id: String(r.id),
    type,
    amount: Number(r.amount ?? 0),
    category_id: r.category_id ? String(r.category_id) : null,
    tx_date: String(r.tx_date),
    tx_time: String(r.tx_time ?? ''),
    note: String(r.note ?? ''),
    counterparty: String(r.counterparty ?? ''),
    bank_name: String(r.bank_name ?? ''),
    slip_ref: String(r.slip_ref ?? ''),
    source,
    needs_review: Number(r.needs_review ?? 0),
    created_at: String(r.created_at),
    updated_at: String(r.updated_at),
  };
}

export async function findDuplicateTransaction(params: {
  slipRef?: string;
  amount: number;
  txDate: string;
  txTime?: string;
}): Promise<Transaction | null> {
  await ensureSchema();
  const db = getDb();
  const ref = params.slipRef?.trim();
  if (ref && ref.length >= 6) {
    const byRef = await db.execute({
      sql: `SELECT * FROM transactions WHERE slip_ref = ? LIMIT 1`,
      args: [ref],
    });
    if (byRef.rows.length > 0) {
      return rowToTransaction(byRef.rows[0]);
    }
  }

  const time = params.txTime?.trim();
  if (time && params.amount > 0 && params.txDate) {
    const byAmountDateTime = await db.execute({
      sql: `SELECT * FROM transactions WHERE ABS(amount - ?) < 0.005 AND tx_date = ? AND tx_time = ? LIMIT 1`,
      args: [params.amount, params.txDate, time],
    });
    if (byAmountDateTime.rows.length > 0) {
      return rowToTransaction(byAmountDateTime.rows[0]);
    }
  }

  return null;
}
