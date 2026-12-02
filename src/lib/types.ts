export type TransactionType = 'income' | 'expense' | 'transfer';
export type CategoryType = 'income' | 'expense';
export type RolloverMode = 'positive_only' | 'allow_negative';

export interface AppSettings {
  rollover_mode: RolloverMode;
  initial_balance: number;
  initial_month: string;
  auto_save_slip: boolean;
}

export interface MyAccount {
  id: string;
  label: string;
  account_name: string;
  account_number: string;
  bank_name: string;
  created_at: string;
}

export interface Category {
  id: string;
  name: string;
  type: CategoryType;
  icon: string;
  color: string;
  sort_order: number;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  category_id: string | null;
  tx_date: string; // YYYY-MM-DD
  tx_time: string; // HH:MM
  note: string;
  counterparty: string;
  bank_name: string;
  slip_ref: string;
  source: 'manual' | 'slip' | 'shortcut' | 'import';
  needs_review: number; // 0 | 1
  created_at: string;
  updated_at: string;
}

export interface MonthlySaving {
  month: string; // YYYY-MM
  amount: number;
  note: string;
  updated_at: string;
}

export interface MonthLedgerEntry {
  month: string; // YYYY-MM
  openingBalance: number;
  income: number;
  expense: number;
  transferTotal: number;
  availableBalance: number;
  savingsDeducted: number;
  endingBalance: number;
  rolloverToNext: number;
}

export interface ParsedSlipData {
  isSlip: boolean;
  amount: number;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  senderName: string;
  senderAccount: string;
  senderBank: string;
  receiverName: string;
  receiverAccount: string;
  receiverBank: string;
  referenceId: string;
  memo: string;
  suggestedCategoryName: string;
}

export interface SlipClassificationResult {
  type: TransactionType;
  counterparty: string;
  bankName: string;
  confidence: 'high' | 'low';
  needsReview: boolean;
  reason: string;
}
