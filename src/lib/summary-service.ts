import {
  getSettings,
  listAllTransactions,
  listCategories,
  listMonthlySavings,
  listMyAccounts,
} from './db';
import { getBangkokCurrentMonth } from './format';
import { computeRolloverLedger, isValidMonth, stepMonth } from './rollover';

export async function buildMonthSummaryPayload(params: {
  month?: string | null;
  trendMonths?: number;
}) {
  const targetMonth =
    params.month && isValidMonth(params.month)
      ? params.month
      : getBangkokCurrentMonth();
  const trendMonths = Math.min(24, Math.max(3, params.trendMonths ?? 6));

  const [settings, categories, myAccounts, allTransactions, monthlySavings] =
    await Promise.all([
      getSettings(),
      listCategories(),
      listMyAccounts(),
      listAllTransactions(),
      listMonthlySavings(),
    ]);

  const { targetSummary, ledger, totalSavings } = computeRolloverLedger({
    transactions: allTransactions,
    monthlySavings,
    rolloverMode: settings.rollover_mode,
    initialBalance: settings.initial_balance,
    initialMonth: settings.initial_month,
    targetMonth,
  });

  const monthTransactions = allTransactions.filter((tx) =>
    tx.tx_date.startsWith(targetMonth)
  );
  const needsReviewCount = allTransactions.filter(
    (tx) => tx.needs_review === 1
  ).length;

  // Build expense & income category breakdown for targetMonth
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const expenseByCategoryMap = new Map<
    string,
    { categoryId: string; name: string; icon: string; color: string; amount: number; count: number }
  >();

  for (const tx of monthTransactions) {
    if (tx.type !== 'expense') continue;
    const cat = tx.category_id ? catMap.get(tx.category_id) : undefined;
    const key = cat?.id ?? 'uncategorized';
    const existing = expenseByCategoryMap.get(key) ?? {
      categoryId: key,
      name: cat?.name ?? 'อื่นๆ',
      icon: cat?.icon ?? '📦',
      color: cat?.color ?? '#64748b',
      amount: 0,
      count: 0,
    };
    existing.amount = Math.round((existing.amount + tx.amount) * 100) / 100;
    existing.count += 1;
    expenseByCategoryMap.set(key, existing);
  }

  const expenseBreakdown = Array.from(expenseByCategoryMap.values()).sort(
    (a, b) => b.amount - a.amount
  );

  // Build consecutive trend window ending at targetMonth
  const ledgerMap = new Map(ledger.map((e) => [e.month, e]));
  const trend: typeof ledger = [];
  for (let i = trendMonths - 1; i >= 0; i--) {
    const m = stepMonth(targetMonth, -i);
    trend.push(
      ledgerMap.get(m) ?? {
        month: m,
        openingBalance: 0,
        income: 0,
        expense: 0,
        transferTotal: 0,
        availableBalance: 0,
        savingsDeducted: 0,
        endingBalance: 0,
        rolloverToNext: 0,
      }
    );
  }

  const currentMonthSaving = monthlySavings.find((s) => s.month === targetMonth) ?? {
    month: targetMonth,
    amount: 0,
    note: '',
    updated_at: '',
  };

  const monthsWithTransactions = Array.from(
    new Set(
      allTransactions
        .map((tx) => tx.tx_date.slice(0, 7))
        .filter((m) => isValidMonth(m))
    )
  ).sort((a, b) => b.localeCompare(a));

  return {
    month: targetMonth,
    summary: targetSummary,
    totalSavings,
    currentMonthSaving,
    transactions: monthTransactions,
    monthsWithTransactions,
    expenseBreakdown,
    trend,
    ledger,
    needsReviewCount,
    categories,
    myAccounts,
    settings,
  };
}
