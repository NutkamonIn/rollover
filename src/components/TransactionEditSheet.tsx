'use client';

import { useState } from 'react';
import { Trash2, X } from 'lucide-react';
import type { Category, Transaction, TransactionType } from '@/lib/types';

interface TransactionEditSheetProps {
  transaction: Transaction;
  categories: Category[];
  onClose: () => void;
  onSaved: () => void;
}

export function TransactionEditSheet({
  transaction,
  categories,
  onClose,
  onSaved,
}: TransactionEditSheetProps) {
  const [type, setType] = useState<TransactionType>(transaction.type);
  const [amount, setAmount] = useState(String(transaction.amount));
  const [categoryId, setCategoryId] = useState(transaction.category_id ?? '');
  const [txDate, setTxDate] = useState(transaction.tx_date);
  const [txTime, setTxTime] = useState(transaction.tx_time);
  const [note, setNote] = useState(transaction.note);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const scopedCategories = categories.filter((c) => c.type === type);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0) {
      setError('กรุณาใส่จำนวนเงินที่มากกว่า 0');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const res = await fetch(`/api/transactions/${transaction.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type,
          amount: num,
          category_id: type === 'transfer' ? null : categoryId || null,
          tx_date: txDate,
          tx_time: txTime,
          note,
          needs_review: 0,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || 'บันทึกไม่สำเร็จ');
        return;
      }
      onSaved();
    } catch {
      setError('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setSaving(true);
    try {
      await fetch(`/api/transactions/${transaction.id}`, { method: 'DELETE' });
      onSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center">
      <div className="w-full max-w-lg bg-white rounded-t-3xl sm:rounded-3xl p-5 pb-8 shadow-2xl max-h-[90dvh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-slate-900">แก้ไขรายการ</h2>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-600"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          {/* Type switcher */}
          <div className="grid grid-cols-3 gap-2 bg-slate-100 p-1 rounded-2xl">
            {(
              [
                { value: 'expense', label: 'รายจ่าย' },
                { value: 'income', label: 'รายรับ' },
                { value: 'transfer', label: 'โอนตัวเอง' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  setType(opt.value);
                  if (opt.value !== 'transfer') {
                    const first = categories.find((c) => c.type === opt.value);
                    if (first) setCategoryId(first.id);
                  }
                }}
                className={`py-2 rounded-xl text-sm font-semibold transition ${
                  type === opt.value
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">
              จำนวนเงิน (บาท)
            </label>
            <input
              type="number"
              step="0.01"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full px-4 py-3 rounded-2xl border border-slate-200 text-2xl font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
              required
            />
          </div>

          {type !== 'transfer' && (
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1.5">
                หมวดหมู่
              </label>
              <div className="grid grid-cols-2 gap-2">
                {scopedCategories.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCategoryId(c.id)}
                    className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-left text-sm transition ${
                      categoryId === c.id
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900 font-semibold'
                        : 'border-slate-200 text-slate-700'
                    }`}
                  >
                    <span>{c.icon}</span>
                    <span className="truncate">{c.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                วันที่
              </label>
              <input
                type="date"
                value={txDate}
                onChange={(e) => setTxDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                เวลา (ถ้ามี)
              </label>
              <input
                type="time"
                value={txTime}
                onChange={(e) => setTxTime(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">
              หมายเหตุ / คู่ค้า
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="เช่น ค่ากาแฟ, เงินเดือน..."
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          {transaction.slip_ref && (
            <p className="text-xs text-slate-400">
              อ้างอิงสลิป: {transaction.slip_ref} ({transaction.bank_name || 'ธนาคาร'})
            </p>
          )}

          {error && <p className="text-sm text-rose-600">{error}</p>}

          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={handleDelete}
              disabled={saving}
              className="px-4 py-3 rounded-2xl border border-rose-200 text-rose-600 font-semibold text-sm flex items-center gap-1.5 active:scale-95 transition"
            >
              <Trash2 className="w-4 h-4" />
              ลบ
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-3 rounded-2xl bg-emerald-600 text-white font-bold text-sm shadow-md shadow-emerald-600/20 active:scale-[0.98] transition disabled:opacity-50"
            >
              {saving ? 'กำลังบันทึก...' : 'บันทึกการแก้ไข'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
