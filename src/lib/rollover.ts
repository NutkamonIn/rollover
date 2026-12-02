import type { MonthLedgerEntry, MonthlySaving, RolloverMode, Transaction } from './types';

const MONTH_RE = /^\d{4}-\d{2}$/;

export function isValidMonth(month: string): boolean {
  if (!MONTH_RE.test(month)) return false;
  const [, mm] = month.split('-').map(Number);
  return mm >= 1 && mm <= 12;
}

export function stepMonth(month: string, delta: number): string {
  const [year, mon] = month.split('-').map(Number);
  const d = new Date(Date.UTC(year, mon - 1 + delta, 1));
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function iterateMonths(startMonth: string, endMonth: string): string[] {
  if (!isValidMonth(startMonth) || !isValidMonth(endMonth)) {
    return [];
  }
  if (startMonth > endMonth) return [];
  const result: string[] = [];
  let cursor = startMonth;
  let guard = 0;
  while (cursor <= endMonth && guard < 1200) {
    result.push(cursor);
    cursor = stepMonth(cursor, 1);
    guard++;
  }
  return result;
}

export interface ComputeRolloverInput {
  transactions: Pick<Transaction, 'type' | 'amount' | 'tx_date'>[];
  monthlySavings: Pick<MonthlySaving, 'month' | 'amount'>[];
  rolloverMode: RolloverMode;
  initialBalance: number;
  initialMonth: string; // YYYY-MM or ''
  targetMonth: string; // YYYY-MM
}

export interface ComputeRolloverOutput {
  targetSummary: MonthLedgerEntry;
  ledger: MonthLedgerEntry[];
  totalSavings: number;
}

function roundMoney(n: number): number {
  return Math.round(n * 100) / 100;
}

export function computeRolloverLedger(input: ComputeRolloverInput): ComputeRolloverOutput {
  const {
    transactions,
    monthlySavings,
    rolloverMode,
    initialBalance,
    initialMonth,
    targetMonth,
  } = input;

  const monthlyIncome = new Map<string, number>();
  const monthlyExpense = new Map<string, number>();
  const monthlyTransfer = new Map<string, number>();
  const savingsMap = new Map<string, number>();

  const candidateMonths: string[] = [targetMonth];
  if (isValidMonth(initialMonth)) {
    candidateMonths.push(initialMonth);
  }

  for (const tx of transactions) {
    const m = tx.tx_date.slice(0, 7);
    if (!isValidMonth(m)) continue;
    candidateMonths.push(m);
    const amt = Number(tx.amount) || 0;
    if (tx.type === 'income') {
      monthlyIncome.set(m, (monthlyIncome.get(m) ?? 0) + amt);
    } else if (tx.type === 'expense') {
      monthlyExpense.set(m, (monthlyExpense.get(m) ?? 0) + amt);
    } else if (tx.type === 'transfer') {
      monthlyTransfer.set(m, (monthlyTransfer.get(m) ?? 0) + amt);
    }
  }

  let totalSavings = 0;
  for (const s of monthlySavings) {
    if (!isValidMonth(s.month)) continue;
    candidateMonths.push(s.month);
    const amt = Math.max(0, Number(s.amount) || 0);
    savingsMap.set(s.month, amt);
    totalSavings += amt;
  }

  candidateMonths.sort();
  const startMonth = candidateMonths[0];
  const endMonth = candidateMonths[candidateMonths.length - 1];
  const allMonths = iterateMonths(startMonth, endMonth);

  const hasExplicitInitialMonth = isValidMonth(initialMonth);
  let prevRollover = 0;
  const ledger: MonthLedgerEntry[] = [];

  for (let i = 0; i < allMonths.length; i++) {
    const month = allMonths[i];
    let opening = prevRollover;
    if (hasExplicitInitialMonth) {
      if (month === initialMonth) {
        opening = initialBalance;
      } else if (month < initialMonth) {
        opening = 0;
      }
    } else if (i === 0 && initialBalance !== 0) {
      opening = initialBalance;
    }

    const income = roundMoney(monthlyIncome.get(month) ?? 0);
    const expense = roundMoney(monthlyExpense.get(month) ?? 0);
    const transferTotal = roundMoney(monthlyTransfer.get(month) ?? 0);
    const availableBalance = roundMoney(opening + income - expense);
    const savingsDeducted = roundMoney(savingsMap.get(month) ?? 0);
    const endingBalance = roundMoney(availableBalance - savingsDeducted);
    const rolloverToNext =
      rolloverMode === 'positive_only'
        ? roundMoney(Math.max(0, endingBalance))
        : endingBalance;

    const entry: MonthLedgerEntry = {
      month,
      openingBalance: roundMoney(opening),
      income,
      expense,
      transferTotal,
      availableBalance,
      savingsDeducted,
      endingBalance,
      rolloverToNext,
    };
    ledger.push(entry);
    prevRollover = rolloverToNext;
  }

  const targetSummary =
    ledger.find((e) => e.month === targetMonth) ?? {
      month: targetMonth,
      openingBalance: 0,
      income: 0,
      expense: 0,
      transferTotal: 0,
      availableBalance: 0,
      savingsDeducted: 0,
      endingBalance: 0,
      rolloverToNext: 0,
    };

  return {
    targetSummary,
    ledger,
    totalSavings: roundMoney(totalSavings),
  };
}
