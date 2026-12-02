'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle2,
  ImagePlus,
  Loader2,
  PenLine,
  ScanLine,
  Trash2,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import {
  formatBaht,
  formatThaiDate,
  formatThaiMonthShort,
  getBangkokToday,
} from '@/lib/format';
import { compressImageForUpload } from '@/lib/image-compress';
import type {
  Category,
  ParsedSlipData,
  SlipClassificationResult,
  TransactionType,
} from '@/lib/types';

interface SlipDraftItem {
  localId: string;
  fileName: string;
  previewUrl: string;
  status: 'scanning' | 'ready' | 'error' | 'saved';
  error?: string;
  parsed?: ParsedSlipData;
  classification?: SlipClassificationResult;
  isDuplicate?: boolean;
  savedId?: string;
  // Editable fields
  type: TransactionType;
  amount: string;
  categoryId: string;
  txDate: string;
  txTime: string;
  note: string;
  counterparty: string;
  bankName: string;
  slipRef: string;
}

export default function AddPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'slip' | 'manual'>('slip');
  const [categories, setCategories] = useState<Category[]>([]);

  // Batch slip state
  const [drafts, setDrafts] = useState<SlipDraftItem[]>([]);
  const [savingAll, setSavingAll] = useState(false);

  // Manual form state
  const [manualType, setManualType] = useState<TransactionType>('expense');
  const [manualAmount, setManualAmount] = useState('');
  const [manualCategoryId, setManualCategoryId] = useState('');
  const [manualDate, setManualDate] = useState(() => getBangkokToday());
  const [manualNote, setManualNote] = useState('');
  const [manualBusy, setManualBusy] = useState(false);
  const [manualFeedback, setManualFeedback] = useState('');

  useEffect(() => {
    fetch('/api/categories', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        const cats = (d.categories ?? []) as Category[];
        setCategories(cats);
        const firstExp = cats.find((c) => c.type === 'expense');
        if (firstExp) setManualCategoryId(firstExp.id);
      })
      .catch(() => undefined);
  }, []);

  const handleSelectFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    e.target.value = '';

    const initialItems: SlipDraftItem[] = files.map((file) => ({
      localId: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      fileName: file.name,
      previewUrl: URL.createObjectURL(file),
      status: 'scanning',
      type: 'expense',
      amount: '',
      categoryId: '',
      txDate: getBangkokToday(),
      txTime: '',
      note: '',
      counterparty: '',
      bankName: '',
      slipRef: '',
    }));

    setDrafts((prev) => [...initialItems, ...prev]);

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const itemId = initialItems[i].localId;
      try {
        const compressed = await compressImageForUpload(file);
        const formData = new FormData();
        formData.append('image', compressed.blob, file.name || 'slip.jpg');

        const res = await fetch('/api/slips/parse', {
          method: 'POST',
          body: formData,
        });
        const data = await res.json();

        if (!res.ok || !data.ok) {
          setDrafts((prev) =>
            prev.map((d) =>
              d.localId === itemId
                ? {
                    ...d,
                    status: 'error',
                    error: data.error || 'ไม่สามารถอ่านสลิปนี้ได้',
                  }
                : d
            )
          );
          continue;
        }

        const parsed = data.parsed as ParsedSlipData;
        const classification = data.classification as SlipClassificationResult;

        setDrafts((prev) =>
          prev.map((d) =>
            d.localId === itemId
              ? {
                  ...d,
                  status: 'ready',
                  parsed,
                  classification,
                  isDuplicate: Boolean(data.isDuplicate),
                  type: classification.type,
                  amount: String(parsed.amount),
                  categoryId: data.suggestedCategoryId || '',
                  txDate: parsed.date,
                  txTime: parsed.time,
                  note: data.defaultNote || '',
                  counterparty: classification.counterparty,
                  bankName: classification.bankName,
                  slipRef: parsed.referenceId,
                }
              : d
          )
        );
      } catch {
        setDrafts((prev) =>
          prev.map((d) =>
            d.localId === itemId
              ? { ...d, status: 'error', error: 'เกิดข้อผิดพลาดระหว่างอัปโหลดสลิป' }
              : d
          )
        );
      }
    }
  };

  const updateDraft = (localId: string, patch: Partial<SlipDraftItem>) => {
    setDrafts((prev) =>
      prev.map((d) => (d.localId === localId ? { ...d, ...patch } : d))
    );
  };

  const removeDraft = (localId: string) => {
    setDrafts((prev) => prev.filter((d) => d.localId !== localId));
  };

  const saveOneDraft = async (item: SlipDraftItem) => {
    const amt = Number(item.amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      updateDraft(item.localId, { error: 'จำนวนเงินไม่ถูกต้อง' });
      return;
    }

    const res = await fetch('/api/transactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: item.type,
        amount: amt,
        category_id: item.type === 'transfer' ? null : item.categoryId || null,
        tx_date: item.txDate,
        tx_time: item.txTime,
        note: item.note,
        counterparty: item.counterparty,
        bank_name: item.bankName,
        slip_ref: item.slipRef,
        source: 'slip',
        needs_review: 0,
        skip_duplicate_check: item.isDuplicate,
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      updateDraft(item.localId, { error: data.error || 'บันทึกไม่สำเร็จ' });
      return;
    }

    updateDraft(item.localId, {
      status: 'saved',
      savedId: data.transaction?.id,
      error: undefined,
    });
  };

  const handleSaveAllReady = async () => {
    const readyItems = drafts.filter((d) => d.status === 'ready' && !d.isDuplicate);
    if (readyItems.length === 0) return;
    setSavingAll(true);
    try {
      for (const item of readyItems) {
        await saveOneDraft(item);
      }
    } finally {
      setSavingAll(false);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(manualAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setManualFeedback('กรุณาใส่จำนวนเงินที่มากกว่า 0');
      return;
    }
    setManualBusy(true);
    setManualFeedback('');
    try {
      const res = await fetch('/api/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: manualType,
          amount: amt,
          category_id: manualType === 'transfer' ? null : manualCategoryId || null,
          tx_date: manualDate,
          note: manualNote,
          source: 'manual',
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setManualFeedback(d.error || 'บันทึกไม่สำเร็จ');
        return;
      }
      setManualAmount('');
      setManualNote('');
      router.push(`/?month=${manualDate.slice(0, 7)}`);
    } finally {
      setManualBusy(false);
    }
  };

  const manualScopedCategories = categories.filter((c) => c.type === manualType);
  const readyNonDupCount = drafts.filter((d) => d.status === 'ready' && !d.isDuplicate).length;

  return (
    <AppShell>
      <header className="sticky top-0 z-30 bg-slate-50/90 backdrop-blur-md border-b border-slate-200/70 pt-safe px-4 py-3">
        <h1 className="text-lg font-bold text-slate-900">เพิ่มรายการ</h1>
        <div className="grid grid-cols-2 gap-2 bg-slate-200/70 p-1 rounded-2xl mt-2.5">
          <button
            type="button"
            onClick={() => setMode('slip')}
            className={`py-2 rounded-xl text-sm font-semibold flex items-center justify-center gap-1.5 transition ${
              mode === 'slip'
                ? 'bg-white text-emerald-700 shadow-xs'
                : 'text-slate-600'
            }`}
          >
            <ScanLine className="w-4 h-4" />
            สแกนสลิป (AI)
          </button>
          <button
            type="button"
            onClick={() => setMode('manual')}
            className={`py-2 rounded-xl text-sm font-semibold flex items-center justify-center gap-1.5 transition ${
              mode === 'manual'
                ? 'bg-white text-emerald-700 shadow-xs'
                : 'text-slate-600'
            }`}
          >
            <PenLine className="w-4 h-4" />
            จดเอง
          </button>
        </div>
      </header>

      <div className="px-4 pt-4 space-y-4">
        {mode === 'slip' ? (
          <>
            {/* Slip Picker Card */}
            <label className="block cursor-pointer rounded-3xl border-2 border-dashed border-emerald-400 bg-emerald-50/70 p-6 text-center active:scale-[0.99] transition">
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={handleSelectFiles}
                className="hidden"
              />
              <div className="w-14 h-14 rounded-2xl bg-emerald-600 text-white flex items-center justify-center mx-auto shadow-md shadow-emerald-600/25">
                <ImagePlus className="w-7 h-7" />
              </div>
              <p className="text-base font-bold text-emerald-950 mt-3">
                เลือกรูปสลิปจาก iPhone
              </p>
              <p className="text-xs text-emerald-700 mt-1">
                เลือกทีเดียวหลายสลิปได้ • ระบบจะแยก รายรับ / รายจ่าย / โอนตัวเอง ให้อัตโนมัติ
              </p>
            </label>

            {readyNonDupCount > 1 && (
              <button
                type="button"
                onClick={handleSaveAllReady}
                disabled={savingAll}
                className="w-full py-3.5 rounded-2xl bg-emerald-600 text-white font-bold text-sm shadow-lg shadow-emerald-600/20 active:scale-[0.98] transition disabled:opacity-50"
              >
                {savingAll
                  ? 'กำลังบันทึกทั้งหมด...'
                  : `บันทึกทั้งหมด (${readyNonDupCount} รายการ)`}
              </button>
            )}

            {/* Draft Cards */}
            <div className="space-y-4">
              {drafts.map((item) => {
                const scopedCats = categories.filter((c) => c.type === item.type);
                return (
                  <div
                    key={item.localId}
                    className="bg-white rounded-3xl border border-slate-200/80 p-4 shadow-2xs space-y-3"
                  >
                    <div className="flex items-start gap-3">
                      <img
                        src={item.previewUrl}
                        alt={item.fileName}
                        className="w-16 h-20 object-cover rounded-xl border border-slate-200 shrink-0 bg-slate-100"
                      />
                      <div className="flex-1 min-w-0">
                        {item.status === 'scanning' && (
                          <div className="flex items-center gap-2 text-emerald-700 text-sm font-semibold py-2">
                            <Loader2 className="w-4 h-4 animate-spin" />
                            กำลังอ่านสลิปด้วย AI...
                          </div>
                        )}

                        {item.status === 'error' && (
                          <div className="text-rose-600 text-sm space-y-1">
                            <p className="font-semibold flex items-center gap-1.5">
                              <AlertCircle className="w-4 h-4 shrink-0" />
                              อ่านสลิปไม่สำเร็จ
                            </p>
                            <p className="text-xs text-rose-500">{item.error}</p>
                          </div>
                        )}

                        {item.status === 'saved' && (
                          <div className="text-emerald-700 text-sm py-1 space-y-1.5">
                            <p className="font-bold flex items-center gap-1.5">
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                              บันทึกเรียบร้อยแล้ว ({formatBaht(Number(item.amount) || 0)})
                            </p>
                            <p className="text-xs text-slate-500">
                              วันที่ {formatThaiDate(item.txDate)}
                              {item.note ? ` • ${item.note}` : ''}
                            </p>
                            <Link
                              href={`/?month=${item.txDate.slice(0, 7)}`}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full"
                            >
                              ดูรายการในเดือน {formatThaiMonthShort(item.txDate.slice(0, 7))} →
                            </Link>
                          </div>
                        )}

                        {item.status === 'ready' && (
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                                  item.type === 'income'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : item.type === 'transfer'
                                    ? 'bg-slate-200 text-slate-700'
                                    : 'bg-rose-100 text-rose-800'
                                }`}
                              >
                                {item.type === 'income'
                                  ? 'รายรับ'
                                  : item.type === 'transfer'
                                  ? 'โอนตัวเอง'
                                  : 'รายจ่าย'}
                              </span>
                              {item.classification?.needsReview && (
                                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                                  กรุณายืนยันประเภท
                                </span>
                              )}
                              {item.isDuplicate && (
                                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700">
                                  สลิปซ้ำกับที่เคยบันทึก
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-500">
                              {item.classification?.reason}
                            </p>
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => removeDraft(item.localId)}
                        aria-label="นำออก"
                        className="p-2 rounded-xl text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {item.status === 'ready' && (
                      <div className="space-y-3 pt-2 border-t border-slate-100">
                        <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl">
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
                                const firstCat = categories.find(
                                  (c) => c.type === opt.value
                                );
                                updateDraft(item.localId, {
                                  type: opt.value,
                                  categoryId:
                                    opt.value === 'transfer'
                                      ? ''
                                      : firstCat?.id ?? item.categoryId,
                                });
                              }}
                              className={`py-1.5 rounded-lg text-xs font-semibold transition ${
                                item.type === opt.value
                                  ? 'bg-white text-slate-900 shadow-2xs'
                                  : 'text-slate-500'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[11px] text-slate-500 mb-1">
                              จำนวนเงิน
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              inputMode="decimal"
                              value={item.amount}
                              onChange={(e) =>
                                updateDraft(item.localId, { amount: e.target.value })
                              }
                              className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold tabular-nums text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-500 mb-1">
                              วันที่
                            </label>
                            <input
                              type="date"
                              value={item.txDate}
                              onChange={(e) =>
                                updateDraft(item.localId, { txDate: e.target.value })
                              }
                              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                            />
                          </div>
                        </div>

                        {item.type !== 'transfer' && (
                          <div>
                            <label className="block text-[11px] text-slate-500 mb-1">
                              หมวดหมู่
                            </label>
                            <select
                              value={item.categoryId}
                              onChange={(e) =>
                                updateDraft(item.localId, { categoryId: e.target.value })
                              }
                              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                            >
                              {scopedCats.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.icon} {c.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        <div>
                          <label className="block text-[11px] text-slate-500 mb-1">
                            หมายเหตุ / คู่ค้า
                          </label>
                          <input
                            type="text"
                            value={item.note}
                            onChange={(e) =>
                              updateDraft(item.localId, { note: e.target.value })
                            }
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                          />
                        </div>

                        {item.error && (
                          <p className="text-xs text-rose-600">{item.error}</p>
                        )}

                        <button
                          type="button"
                          onClick={() => saveOneDraft(item)}
                          className="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-bold active:scale-[0.98] transition"
                        >
                          {item.isDuplicate ? 'ยืนยันบันทึกซ้ำอีกครั้ง' : 'บันทึกรายการนี้'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <form
            onSubmit={handleManualSubmit}
            className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-4 shadow-2xs"
          >
            <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-2xl">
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
                    setManualType(opt.value);
                    if (opt.value !== 'transfer') {
                      const first = categories.find((c) => c.type === opt.value);
                      if (first) setManualCategoryId(first.id);
                    }
                  }}
                  className={`py-2 rounded-xl text-sm font-semibold transition ${
                    manualType === opt.value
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
                placeholder="0.00"
                value={manualAmount}
                onChange={(e) => setManualAmount(e.target.value)}
                className="w-full px-4 py-3.5 rounded-2xl border border-slate-200 text-3xl font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                required
              />
            </div>

            {manualType !== 'transfer' && (
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1.5">
                  หมวดหมู่
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {manualScopedCategories.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setManualCategoryId(c.id)}
                      className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-left text-sm transition ${
                        manualCategoryId === c.id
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

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                วันที่
              </label>
              <input
                type="date"
                value={manualDate}
                onChange={(e) => setManualDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                หมายเหตุ
              </label>
              <input
                type="text"
                value={manualNote}
                onChange={(e) => setManualNote(e.target.value)}
                placeholder="เช่น ข้าวกลางวัน, เงินเดือน..."
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            {manualFeedback && (
              <p className="text-sm text-rose-600">{manualFeedback}</p>
            )}

            <button
              type="submit"
              disabled={manualBusy}
              className="w-full py-3.5 rounded-2xl bg-emerald-600 text-white font-bold text-sm shadow-lg shadow-emerald-600/20 active:scale-[0.98] transition disabled:opacity-50"
            >
              {manualBusy ? 'กำลังบันทึก...' : 'บันทึกรายการ'}
            </button>
          </form>
        )}
      </div>
    </AppShell>
  );
}
