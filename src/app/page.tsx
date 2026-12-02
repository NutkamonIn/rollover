'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  PiggyBank,
  Plus,
  Search,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { TransactionEditSheet } from '@/components/TransactionEditSheet';
import {
  formatBaht,
  formatThaiDate,
  formatThaiMonthLong,
  formatThaiMonthShort,
  getBangkokCurrentMonth,
} from '@/lib/format';
import { stepMonth } from '@/lib/rollover';
import type {
  AppSettings,
  Category,
  MonthLedgerEntry,
  MonthlySaving,
  Transaction,
} from '@/lib/types';

interface SummaryResponse {
  month: string;
  summary: MonthLedgerEntry;
  totalSavings: number;
  currentMonthSaving: MonthlySaving;
  transactions: Transaction[];
  monthsWithTransactions?: string[];
  needsReviewCount: number;
  categories: Category[];
  settings: AppSettings;
}

export default function HomePage() {
  const currentMonth = useMemo(() => getBangkokCurrentMonth(), []);
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [data, setData] = useState<SummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState<'all' | 'expense' | 'income' | 'transfer' | 'review'>('all');
  const [search, setSearch] = useState('');
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  // Support deep link /?month=YYYY-MM cleanly without breaking static prerendering
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const m = params.get('month');
    if (m && /^\d{4}-\d{2}$/.test(m)) {
      setSelectedMonth(m);
    }
  }, []);

  // Monthly savings modal state
  const [showSavingsModal, setShowSavingsModal] = useState(false);
  const [savingInput, setSavingInput] = useState('');
  const [savingNote, setSavingNote] = useState('');
  const [savingBusy, setSavingBusy] = useState(false);

  const loadSummary = useCallback(async (month: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/summary?month=${month}`, { cache: 'no-store' });
      if (res.ok) {
        const json = (await res.json()) as SummaryResponse;
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSummary(selectedMonth);
  }, [selectedMonth, loadSummary]);

  const catMap = useMemo(() => {
    const map = new Map<string, Category>();
    for (const c of data?.categories ?? []) {
      map.set(c.id, c);
    }
    return map;
  }, [data?.categories]);

  const filteredTransactions = useMemo(() => {
    const list = data?.transactions ?? [];
    const q = search.trim().toLowerCase();
    return list.filter((tx) => {
      if (filterType === 'review') {
        if (tx.needs_review !== 1) return false;
      } else if (filterType !== 'all' && tx.type !== filterType) {
        return false;
      }
      if (!q) return true;
      const catName = tx.category_id ? catMap.get(tx.category_id)?.name ?? '' : '';
      return (
        tx.note.toLowerCase().includes(q) ||
        tx.counterparty.toLowerCase().includes(q) ||
        catName.toLowerCase().includes(q)
      );
    });
  }, [data?.transactions, filterType, search, catMap]);

  const groupedByDate = useMemo(() => {
    const groups = new Map<string, Transaction[]>();
    for (const tx of filteredTransactions) {
      const list = groups.get(tx.tx_date) ?? [];
      list.push(tx);
      groups.set(tx.tx_date, list);
    }
    return Array.from(groups.entries());
  }, [filteredTransactions]);

  const openSavingsModal = () => {
    setSavingInput(
      data?.currentMonthSaving?.amount ? String(data.currentMonthSaving.amount) : ''
    );
    setSavingNote(data?.currentMonthSaving?.note ?? '');
    setShowSavingsModal(true);
  };

  const handleSaveMonthlySavings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBusy(true);
    try {
      await fetch('/api/monthly-savings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          month: selectedMonth,
          amount: Number(savingInput) || 0,
          note: savingNote,
        }),
      });
      setShowSavingsModal(false);
      await loadSummary(selectedMonth);
    } finally {
      setSavingBusy(false);
    }
  };

  const summary = data?.summary;
  const rolloverNextLabel =
    data?.settings.rollover_mode === 'positive_only' && (summary?.endingBalance ?? 0) < 0
      ? 'รีเซ็ตเดือนหน้าเป็น ฿0'
      : `ยกไปเดือนหน้า ${formatBaht(summary?.rolloverToNext ?? 0)}`;

  return (
    <AppShell>
      {/* Sticky Top Month Header */}
      <header className="sticky top-0 z-30 bg-slate-50/90 backdrop-blur-md border-b border-slate-200/70 pt-safe">
        <div className="px-4 py-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setSelectedMonth((m) => stepMonth(m, -1))}
            aria-label="เดือนก่อนหน้า"
            className="w-9 h-9 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-700 active:scale-95 transition"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <div className="flex flex-col items-center">
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold text-slate-900">
                {formatThaiMonthLong(selectedMonth)}
              </h1>
              {selectedMonth !== currentMonth && (
                <button
                  type="button"
                  onClick={() => setSelectedMonth(currentMonth)}
                  className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700"
                >
                  เดือนนี้
                </button>
              )}
            </div>
            <p className="text-[11px] text-slate-400">
              {formatThaiMonthShort(stepMonth(selectedMonth, -1))} →{' '}
              <span className="text-slate-600 font-medium">
                {formatThaiMonthShort(selectedMonth)}
              </span>{' '}
              → {formatThaiMonthShort(stepMonth(selectedMonth, 1))}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setSelectedMonth((m) => stepMonth(m, 1))}
            aria-label="เดือนถัดไป"
            className="w-9 h-9 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-700 active:scale-95 transition"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </header>

      <div className="px-4 pt-4 space-y-4">
        {/* Hero Rollover Card */}
        <section className="rounded-3xl bg-gradient-to-br from-emerald-600 via-emerald-600 to-teal-700 text-white p-5 shadow-lg shadow-emerald-600/20">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-emerald-100 flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5" />
                คงเหลือสุทธิเดือนนี้
              </p>
              <p className="text-3xl sm:text-4xl font-bold tabular-nums tracking-tight mt-1">
                {loading && !summary ? '฿...' : formatBaht(summary?.endingBalance ?? 0)}
              </p>
            </div>
            <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-white/15 backdrop-blur-xs text-white shrink-0">
              {rolloverNextLabel}
            </span>
          </div>

          {/* Formula breakdown */}
          <div className="mt-4 pt-3 border-t border-white/15 text-xs text-emerald-50 flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums">
            <span>ยกมา {formatBaht(summary?.openingBalance ?? 0)}</span>
            <span>+ รับ {formatBaht(summary?.income ?? 0)}</span>
            <span>− จ่าย {formatBaht(summary?.expense ?? 0)}</span>
            {(summary?.savingsDeducted ?? 0) > 0 && (
              <span>− ออม {formatBaht(summary?.savingsDeducted ?? 0)}</span>
            )}
          </div>
        </section>

        {/* 3 Metric Cards */}
        <section className="grid grid-cols-3 gap-2.5">
          <div className="bg-white rounded-2xl p-3 border border-slate-200/70 shadow-2xs">
            <p className="text-[11px] text-slate-500 font-medium">ยกมาจากเดือนก่อน</p>
            <p className="text-sm sm:text-base font-bold text-slate-900 tabular-nums mt-1">
              {formatBaht(summary?.openingBalance ?? 0)}
            </p>
          </div>
          <div className="bg-white rounded-2xl p-3 border border-slate-200/70 shadow-2xs">
            <p className="text-[11px] text-emerald-600 font-medium flex items-center gap-1">
              <ArrowDownLeft className="w-3 h-3" /> รายรับ
            </p>
            <p className="text-sm sm:text-base font-bold text-emerald-700 tabular-nums mt-1">
              {formatBaht(summary?.income ?? 0)}
            </p>
          </div>
          <div className="bg-white rounded-2xl p-3 border border-slate-200/70 shadow-2xs">
            <p className="text-[11px] text-rose-600 font-medium flex items-center gap-1">
              <ArrowUpRight className="w-3 h-3" /> รายจ่าย
            </p>
            <p className="text-sm sm:text-base font-bold text-rose-700 tabular-nums mt-1">
              {formatBaht(summary?.expense ?? 0)}
            </p>
          </div>
        </section>

        {/* Monthly Savings Quick Strip */}
        <button
          type="button"
          onClick={openSavingsModal}
          className="w-full bg-white rounded-2xl px-4 py-3 border border-slate-200/70 shadow-2xs flex items-center justify-between active:scale-[0.99] transition text-left"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <PiggyBank className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-800">
                แบ่งเก็บเงินออมเดือนนี้
              </p>
              <p className="text-xs text-slate-500">
                {(summary?.savingsDeducted ?? 0) > 0
                  ? `หักออม ${formatBaht(summary?.savingsDeducted ?? 0)} ก่อนยกยอด • ออมสะสม ${formatBaht(data?.totalSavings ?? 0)}`
                  : `ยังไม่ได้หักออมเดือนนี้ • สะสมรวม ${formatBaht(data?.totalSavings ?? 0)}`}
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
            ตั้งค่า
          </span>
        </button>

        {/* Review Alert Banner */}
        {(data?.needsReviewCount ?? 0) > 0 && (
          <button
            type="button"
            onClick={() => setFilterType('review')}
            className="w-full rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 flex items-center justify-between text-left"
          >
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-amber-900">
                  มี {data?.needsReviewCount} รายการรอตรวจทาน
                </p>
                <p className="text-xs text-amber-700">
                  แตะเพื่อดูรายการที่ส่งเข้าจากสลิป/Shortcut แล้วยืนยันประเภทรายการ
                </p>
              </div>
            </div>
          </button>
        )}

        {/* Filter Chips & Search */}
        <section className="space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาหมายเหตุ, ชื่อผู้โอน/รับ, หมวดหมู่..."
              className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            {(
              [
                { id: 'all', label: 'ทั้งหมด' },
                { id: 'expense', label: 'รายจ่าย' },
                { id: 'income', label: 'รายรับ' },
                { id: 'transfer', label: 'โอนตัวเอง' },
                ...(data?.needsReviewCount
                  ? [{ id: 'review' as const, label: 'รอตรวจทาน' }]
                  : []),
              ] as const
            ).map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setFilterType(chip.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition ${
                  filterType === chip.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-slate-600 border border-slate-200'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </section>

        {/* Transactions List */}
        <section className="space-y-4">
          {!loading && groupedByDate.length === 0 && (
            <div className="bg-white rounded-3xl border border-dashed border-slate-200 p-8 text-center">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-3">
                <Sparkles className="w-6 h-6" />
              </div>
              <p className="font-semibold text-slate-800">ยังไม่มีรายการในเดือนนี้</p>
              <p className="text-xs text-slate-500 mt-1">
                แตะปุ่ม + ด้านล่างเพื่อสแกนสลิปธนาคารหรือจดรายการแรก
              </p>
              {(data?.monthsWithTransactions ?? []).filter((m) => m !== selectedMonth)
                .length > 0 && (
                <div className="mt-4 pt-4 border-t border-slate-100">
                  <p className="text-xs font-medium text-slate-600 mb-2">
                    พบรายการที่บันทึกไว้ในเดือนอื่น:
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {(data?.monthsWithTransactions ?? [])
                      .filter((m) => m !== selectedMonth)
                      .slice(0, 6)
                      .map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setSelectedMonth(m)}
                          className="px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold active:scale-95 transition"
                        >
                          เปิดเดือน {formatThaiMonthShort(m)}
                        </button>
                      ))}
                  </div>
                </div>
              )}
              <Link
                href="/add"
                className="inline-flex items-center gap-1.5 mt-4 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
              >
                <Plus className="w-4 h-4" />
                เพิ่มรายการ / สแกนสลิป
              </Link>
            </div>
          )}

          {groupedByDate.map(([dateStr, items]) => {
            const dayNet = items.reduce((acc, tx) => {
              if (tx.type === 'income') return acc + tx.amount;
              if (tx.type === 'expense') return acc - tx.amount;
              return acc;
            }, 0);

            return (
              <div key={dateStr} className="space-y-1.5">
                <div className="flex items-center justify-between px-1">
                  <p className="text-xs font-semibold text-slate-500">
                    {formatThaiDate(dateStr)}
                  </p>
                  <p className="text-xs font-medium text-slate-400 tabular-nums">
                    สุทธิ {formatBaht(dayNet, { showSign: true })}
                  </p>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200/70 divide-y divide-slate-100 overflow-hidden shadow-2xs">
                  {items.map((tx) => {
                    const cat = tx.category_id ? catMap.get(tx.category_id) : undefined;
                    const isIncome = tx.type === 'income';
                    const isTransfer = tx.type === 'transfer';

                    return (
                      <button
                        key={tx.id}
                        type="button"
                        onClick={() => setEditingTx(tx)}
                        className="w-full px-3.5 py-3 flex items-center gap-3 text-left active:bg-slate-50 transition"
                      >
                        <div
                          className="w-10 h-10 rounded-xl flex items-center justify-center text-lg shrink-0"
                          style={{
                            backgroundColor: isTransfer
                              ? '#e2e8f0'
                              : `${cat?.color ?? '#64748b'}18`,
                          }}
                        >
                          {isTransfer ? (
                            <ArrowLeftRight className="w-4 h-4 text-slate-600" />
                          ) : (
                            cat?.icon ?? '📦'
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="text-sm font-semibold text-slate-900 truncate">
                              {isTransfer
                                ? 'โอนระหว่างบัญชีตัวเอง'
                                : cat?.name ?? 'อื่นๆ'}
                            </p>
                            {tx.source === 'shortcut' && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 font-medium">
                                Shortcut
                              </span>
                            )}
                            {tx.source === 'slip' && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-medium">
                                สลิป
                              </span>
                            )}
                            {tx.needs_review === 1 && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                                รอตรวจทาน
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 truncate mt-0.5">
                            {[tx.note || tx.counterparty, tx.tx_time].filter(Boolean).join(' • ') ||
                              'แตะเพื่อแก้ไข'}
                          </p>
                        </div>

                        <div className="text-right shrink-0">
                          <p
                            className={`text-sm font-bold tabular-nums ${
                              isTransfer
                                ? 'text-slate-500'
                                : isIncome
                                ? 'text-emerald-600'
                                : 'text-rose-600'
                            }`}
                          >
                            {isTransfer
                              ? formatBaht(tx.amount)
                              : formatBaht(isIncome ? tx.amount : -tx.amount, {
                                  showSign: true,
                                })}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </section>
      </div>

      {/* Edit Sheet */}
      {editingTx && (
        <TransactionEditSheet
          transaction={editingTx}
          categories={data?.categories ?? []}
          onClose={() => setEditingTx(null)}
          onSaved={() => {
            setEditingTx(null);
            loadSummary(selectedMonth);
          }}
        />
      )}

      {/* Monthly Savings Modal */}
      {showSavingsModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center">
          <div className="w-full max-w-lg bg-white rounded-t-3xl sm:rounded-3xl p-5 pb-8 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-lg font-bold text-slate-900">
                แบ่งเข้าเงินออม ({formatThaiMonthLong(selectedMonth)})
              </h2>
              <button
                type="button"
                onClick={() => setShowSavingsModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-4">
              ยอดเงินออมเดือนนี้จะถูกหักออกจากเงินคงเหลือก่อนยกยอดที่เหลือไปเดือนถัดไป
            </p>
            <form onSubmit={handleSaveMonthlySavings} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  จำนวนเงินออม (บาท)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  inputMode="decimal"
                  value={savingInput}
                  onChange={(e) => setSavingInput(e.target.value)}
                  placeholder="0"
                  className="w-full px-4 py-3 rounded-2xl border border-slate-200 text-xl font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  หมายเหตุ (ถ้ามี)
                </label>
                <input
                  type="text"
                  value={savingNote}
                  onChange={(e) => setSavingNote(e.target.value)}
                  placeholder="เช่น เก็บเข้ากองทุน / บัญชีฝากประจำ"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={savingBusy}
                className="w-full py-3 rounded-2xl bg-emerald-600 text-white font-bold text-sm shadow-md shadow-emerald-600/20 disabled:opacity-50"
              >
                {savingBusy ? 'กำลังบันทึก...' : 'บันทึกเงินออมเดือนนี้'}
              </button>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
