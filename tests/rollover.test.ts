import assert from 'node:assert/strict';
import test from 'node:test';
import { computeRolloverLedger } from '../src/lib/rollover.ts';

test('chains monthly leftover rollover consecutively across months and gap months', () => {
  const result = computeRolloverLedger({
    transactions: [
      { type: 'income', amount: 25000, tx_date: '2026-10-01' },
      { type: 'expense', amount: 18000, tx_date: '2026-10-15' },
      // 2026-11 has no transactions (gap month -> carries 7000 through)
      { type: 'income', amount: 25000, tx_date: '2026-12-01' },
      { type: 'expense', amount: 5000, tx_date: '2026-12-05' },
    ],
    monthlySavings: [],
    rolloverMode: 'positive_only',
    initialBalance: 0,
    initialMonth: '',
    targetMonth: '2026-12',
  });

  assert.equal(result.ledger.length, 3);
  assert.equal(result.ledger[0].month, '2026-10');
  assert.equal(result.ledger[0].endingBalance, 7000);
  assert.equal(result.ledger[1].month, '2026-11');
  assert.equal(result.ledger[1].openingBalance, 7000);
  assert.equal(result.ledger[1].endingBalance, 7000);
  assert.equal(result.targetSummary.openingBalance, 7000);
  assert.equal(result.targetSummary.income, 25000);
  assert.equal(result.targetSummary.expense, 5000);
  assert.equal(result.targetSummary.endingBalance, 27000);
});

test('handles positive_only vs allow_negative rollover modes and monthly savings', () => {
  const baseInput = {
    transactions: [
      { type: 'income' as const, amount: 5000, tx_date: '2026-10-01' },
      { type: 'expense' as const, amount: 7000, tx_date: '2026-10-10' },
      { type: 'income' as const, amount: 10000, tx_date: '2026-11-01' },
      { type: 'transfer' as const, amount: 99999, tx_date: '2026-11-02' },
    ],
    monthlySavings: [{ month: '2026-11', amount: 1500 }],
    initialBalance: 0,
    initialMonth: '',
    targetMonth: '2026-11',
  };

  const positiveOnly = computeRolloverLedger({
    ...baseInput,
    rolloverMode: 'positive_only',
  });
  // Oct ended -2000 -> resets to 0 for Nov; Nov = 0 + 10000 - 1500 savings = 8500 (transfer ignored)
  assert.equal(positiveOnly.ledger[0].rolloverToNext, 0);
  assert.equal(positiveOnly.targetSummary.openingBalance, 0);
  assert.equal(positiveOnly.targetSummary.transferTotal, 99999);
  assert.equal(positiveOnly.targetSummary.savingsDeducted, 1500);
  assert.equal(positiveOnly.targetSummary.endingBalance, 8500);
  assert.equal(positiveOnly.totalSavings, 1500);

  const allowNegative = computeRolloverLedger({
    ...baseInput,
    rolloverMode: 'allow_negative',
  });
  // Oct ended -2000 -> carries -2000 to Nov; Nov = -2000 + 10000 - 1500 = 6500
  assert.equal(allowNegative.ledger[0].rolloverToNext, -2000);
  assert.equal(allowNegative.targetSummary.openingBalance, -2000);
  assert.equal(allowNegative.targetSummary.endingBalance, 6500);
});
