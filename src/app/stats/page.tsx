'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AppShell } from '@/components/AppShell';
import {
  formatBaht,
  formatThaiMonthLong,
  formatThaiMonthShort,
  getBangkokCurrentMonth,
} from '@/lib/format';
import { stepMonth } from '@/lib/rollover';
import type { MonthLedgerEntry } from '@/lib/types';

interface ExpenseBreakdownItem {
  categoryId: string;
  name: string;
  icon: string;
  color: string;
  amount: number;
  count: number;
}

interface StatsResponse {
  month: string;
  summary: MonthLedgerEntry;
  totalSavings: number;
  expenseBreakdown: ExpenseBreakdownItem[];
  trend: MonthLedgerEntry[];
}

export default function StatsPage() {
  const [selectedMonth, setSelectedMonth] = useState(() => getBangkokCurrentMonth());
  const [trendSpan, setTrendSpan] = useState<6 | 12>(6);
  const [data, setData] = useState<StatsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadStats = useCallback(async (month: string, span: number) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/summary?month=${month}&trendMonths=${span}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const json = (await res.json()) as StatsResponse;
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats(selectedMonth, trendSpan);
  }, [selectedMonth, trendSpan, loadStats]);

  const totalExpense = useMemo(
    () => (data?.expenseBreakdown ?? []).reduce((sum, item) => sum + item.amount, 0),
    [data?.expenseBreakdown]
  );

  const chartTrendData = useMemo(
    () =>
      (data?.trend ?? []).map((entry) => ({
        ...entry,
        label: formatThaiMonthShort(entry.month),
      })),
    [data?.trend]
  );

  return (
    <AppShell>
      <header className="sticky top-0 z-30 bg-slate-50/90 backdrop-blur-md border-b border-slate-200/70 pt-safe">
        <div className="px-4 py-3 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setSelectedMonth((m) => stepMonth(m, -1))}
            className="w-9 h-9 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-700"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="text-center">
            <h1 className="text-base font-bold text-slate-900">
              สรุปผล • {formatThaiMonthLong(selectedMonth)}
            </h1>
            <p className="text-[11px] text-slate-400">
              ออมสะสมรวม {formatBaht(data?.totalSavings ?? 0)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSelectedMonth((m) => stepMonth(m, 1))}
            className="w-9 h-9 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-700"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </header>

      <div className="px-4 pt-4 space-y-5">
        {/* Expense Donut Chart */}
        <section className="bg-white rounded-3xl border border-slate-200/80 p-4 shadow-2xs">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-sm font-bold text-slate-900">สัดส่วนรายจ่ายตามหมวดหมู่</h2>
            <span className="text-xs font-semibold text-rose-600 tabular-nums">
              รวม {formatBaht(totalExpense)}
            </span>
          </div>

          {!loading && (data?.expenseBreakdown.length ?? 0) === 0 ? (
            <p className="text-xs text-slate-400 text-center py-8">
              ยังไม่มีรายจ่ายในเดือนนี้
            </p>
          ) : (
            <>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data?.expenseBreakdown ?? []}
                      dataKey="amount"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={2}
                    >
                      {(data?.expenseBreakdown ?? []).map((entry) => (
                        <Cell key={entry.categoryId} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: number) => formatBaht(val)}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-2.5 mt-2">
                {(data?.expenseBreakdown ?? []).map((item) => {
                  const pct = totalExpense > 0 ? Math.round((item.amount / totalExpense) * 100) : 0;
                  return (
                    <div key={item.categoryId} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-700">
                          {item.icon} {item.name} ({item.count})
                        </span>
                        <span className="font-bold text-slate-900 tabular-nums">
                          {formatBaht(item.amount)} ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: item.color,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>

        {/* Multi-month Trend Chart */}
        <section className="bg-white rounded-3xl border border-slate-200/80 p-4 shadow-2xs">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-slate-900">
              แนวโน้มรายรับ–รายจ่าย &amp; เงินคงเหลือสะสม
            </h2>
            <div className="flex gap-1 bg-slate-100 p-0.5 rounded-xl">
              {([6, 12] as const).map((span) => (
                <button
                  key={span}
                  type="button"
                  onClick={() => setTrendSpan(span)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                    trendSpan === span
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-500'
                  }`}
                >
                  {span} เดือน
                </button>
              ))}
            </div>
          </div>

          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartTrendData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 10, fill: '#64748b' }} />
                <Tooltip
                  formatter={(value: number, name: string) => {
                    const labelMap: Record<string, string> = {
                      income: 'รายรับ',
                      expense: 'รายจ่าย',
                      endingBalance: 'คงเหลือสุทธิ',
                    };
                    return [formatBaht(value), labelMap[name] ?? name];
                  }}
                />
                <Bar dataKey="income" name="income" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="expense" name="expense" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                <Line
                  type="monotone"
                  dataKey="endingBalance"
                  name="endingBalance"
                  stroke="#0284c7"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className="flex items-center justify-center gap-4 mt-2 text-[11px] text-slate-500">
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" /> รายรับ
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-xs bg-rose-500" /> รายจ่าย
            </span>
            <span className="flex items-center gap-1">
              <span className="w-3 h-0.5 bg-sky-600" /> คงเหลือสุทธิ
            </span>
          </div>
        </section>

        {/* Monthly Rollover Ledger Table */}
        <section className="bg-white rounded-3xl border border-slate-200/80 p-4 shadow-2xs overflow-x-auto">
          <h2 className="text-sm font-bold text-slate-900 mb-3">
            ตารางยกยอดเงินเหลือรายเดือน
          </h2>
          <table className="w-full text-xs text-right tabular-nums">
            <thead>
              <tr className="text-slate-400 border-b border-slate-100">
                <th className="text-left pb-2 font-medium">เดือน</th>
                <th className="pb-2 font-medium">ยกมา</th>
                <th className="pb-2 font-medium">รับ</th>
                <th className="pb-2 font-medium">จ่าย</th>
                <th className="pb-2 font-medium">ยกไป</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {chartTrendData
                .slice()
                .reverse()
                .map((row) => (
                  <tr
                    key={row.month}
                    className={row.month === selectedMonth ? 'bg-emerald-50/70 font-semibold' : ''}
                  >
                    <td className="text-left py-2.5 text-slate-800">{row.label}</td>
                    <td className="py-2.5 text-slate-500">{formatBaht(row.openingBalance)}</td>
                    <td className="py-2.5 text-emerald-600">{formatBaht(row.income)}</td>
                    <td className="py-2.5 text-rose-600">{formatBaht(row.expense)}</td>
                    <td className="py-2.5 text-slate-900 font-bold">
                      {formatBaht(row.rolloverToNext)}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </section>
      </div>
    </AppShell>
  );
}
