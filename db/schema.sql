-- Database schema for Money Rollover PWA (Turso / LibSQL / SQLite)

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS my_accounts (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  account_name TEXT NOT NULL,
  account_number TEXT NOT NULL DEFAULT '',
  bank_name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('income', 'expense')),
  icon TEXT NOT NULL,
  color TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS transactions (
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
);

CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions (tx_date);
CREATE INDEX IF NOT EXISTS idx_transactions_slip_ref ON transactions (slip_ref);

CREATE TABLE IF NOT EXISTS monthly_savings (
  month TEXT PRIMARY KEY,
  amount REAL NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);
