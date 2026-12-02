'use client';

import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Lock,
  Plus,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
  UserCheck,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import type { AppSettings, Category, MyAccount, RolloverMode } from '@/lib/types';

export default function SettingsPage() {
  const [accounts, setAccounts] = useState<MyAccount[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [settings, setSettings] = useState<AppSettings>({
    rollover_mode: 'positive_only',
    initial_balance: 0,
    initial_month: '',
    auto_save_slip: false,
  });
  const [statusInfo, setStatusInfo] = useState({
    authEnabled: false,
    shortcutConfigured: false,
    aiConfigured: false,
    aiProvider: 'groq',
  });

  // Add account form
  const [acctLabel, setAcctLabel] = useState('');
  const [acctName, setAcctName] = useState('');
  const [acctNum, setAcctNum] = useState('');
  const [acctBank, setAcctBank] = useState('');

  // Add category form
  const [catName, setCatName] = useState('');
  const [catType, setCatType] = useState<'expense' | 'income'>('expense');
  const [catIcon, setCatIcon] = useState('🛍️');

  // Rollover edit form
  const [initialBalInput, setInitialBalInput] = useState('0');
  const [initialMonthInput, setInitialMonthInput] = useState('');
  const [savedNotice, setSavedNotice] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://your-app.vercel.app';
  const shortcutUrl = `${origin}/api/shortcut/slip`;

  const loadAll = async () => {
    const [acctRes, catRes, setRes, authRes] = await Promise.all([
      fetch('/api/my-accounts', { cache: 'no-store' }),
      fetch('/api/categories', { cache: 'no-store' }),
      fetch('/api/settings', { cache: 'no-store' }),
      fetch('/api/auth/status', { cache: 'no-store' }),
    ]);

    if (acctRes.ok) {
      const d = await acctRes.json();
      setAccounts(d.accounts ?? []);
    }
    if (catRes.ok) {
      const d = await catRes.json();
      setCategories(d.categories ?? []);
    }
    if (setRes.ok) {
      const d = await setRes.json();
      if (d.settings) {
        setSettings(d.settings);
        setInitialBalInput(String(d.settings.initial_balance ?? 0));
        setInitialMonthInput(d.settings.initial_month ?? '');
      }
    }
    if (authRes.ok) {
      const d = await authRes.json();
      setStatusInfo({
        authEnabled: Boolean(d.authEnabled),
        shortcutConfigured: Boolean(d.shortcutConfigured),
        aiConfigured: Boolean(d.aiConfigured),
        aiProvider: String(d.aiProvider || 'groq'),
      });
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const flashNotice = (msg: string) => {
    setSavedNotice(msg);
    setTimeout(() => setSavedNotice(''), 2500);
  };

  const handleAddAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/my-accounts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        label: acctLabel || 'บัญชีหลัก',
        account_name: acctName,
        account_number: acctNum,
        bank_name: acctBank,
      }),
    });
    if (res.ok) {
      const d = await res.json();
      setAccounts(d.accounts ?? []);
      setAcctLabel('');
      setAcctName('');
      setAcctNum('');
      setAcctBank('');
      flashNotice('เพิ่มบัญชีของฉันเรียบร้อยแล้ว');
    }
  };

  const handleDeleteAccount = async (id: string) => {
    const res = await fetch(`/api/my-accounts/${id}`, { method: 'DELETE' });
    if (res.ok) {
      const d = await res.json();
      setAccounts(d.accounts ?? []);
    }
  };

  const handleSaveRolloverSettings = async (nextMode?: RolloverMode) => {
    const res = await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        rollover_mode: nextMode ?? settings.rollover_mode,
        initial_balance: Number(initialBalInput) || 0,
        initial_month: initialMonthInput,
      }),
    });
    if (res.ok) {
      const d = await res.json();
      setSettings(d.settings);
      flashNotice('บันทึกการตั้งค่ายกยอดแล้ว');
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    const res = await fetch('/api/categories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: catName,
        type: catType,
        icon: catIcon || '📦',
      }),
    });
    if (res.ok) {
      const d = await res.json();
      setCategories(d.categories ?? []);
      setCatName('');
      flashNotice('เพิ่มหมวดหมู่แล้ว');
    }
  };

  const handleDeleteCategory = async (id: string) => {
    const res = await fetch(`/api/categories/${id}`, { method: 'DELETE' });
    if (res.ok) {
      const d = await res.json();
      setCategories(d.categories ?? []);
    }
  };

  const handleCopyShortcutUrl = async () => {
    await navigator.clipboard.writeText(shortcutUrl).catch(() => undefined);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      const res = await fetch('/api/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(json),
      });
      if (res.ok) {
        const d = await res.json();
        await loadAll();
        flashNotice(`นำเข้าข้อมูลสำเร็จ (${d.importedTransactions ?? 0} รายการ)`);
      }
    } catch {
      flashNotice('ไฟล์สำรองข้อมูลไม่ถูกต้อง');
    }
  };

  const handleLockApp = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.reload();
  };

  return (
    <AppShell>
      <header className="sticky top-0 z-30 bg-slate-50/90 backdrop-blur-md border-b border-slate-200/70 pt-safe px-4 py-3 flex items-center justify-between">
        <h1 className="text-lg font-bold text-slate-900">ตั้งค่า</h1>
        {savedNotice && (
          <span className="text-xs font-semibold px-3 py-1 rounded-full bg-emerald-100 text-emerald-800">
            {savedNotice}
          </span>
        )}
      </header>

      <div className="px-4 pt-4 space-y-5">
        {/* System status badges */}
        <section className="grid grid-cols-3 gap-2 text-center">
          <div className="bg-white rounded-2xl p-2.5 border border-slate-200/80">
            <p className="text-[11px] text-slate-500">
              AI ({statusInfo.aiProvider === 'groq' ? 'Groq' : statusInfo.aiProvider === 'openrouter' ? 'OpenRouter' : statusInfo.aiProvider === 'gemini' ? 'Gemini' : 'Custom'})
            </p>
            <p
              className={`text-xs font-bold mt-0.5 ${
                statusInfo.aiConfigured ? 'text-emerald-600' : 'text-amber-600'
              }`}
            >
              {statusInfo.aiConfigured ? 'พร้อมใช้งาน' : 'ยังไม่ใส่ Key'}
            </p>
          </div>
          <div className="bg-white rounded-2xl p-2.5 border border-slate-200/80">
            <p className="text-[11px] text-slate-500">Apple Shortcut</p>
            <p
              className={`text-xs font-bold mt-0.5 ${
                statusInfo.shortcutConfigured ? 'text-emerald-600' : 'text-amber-600'
              }`}
            >
              {statusInfo.shortcutConfigured ? 'พร้อมใช้งาน' : 'ยังไม่ตั้ง Token'}
            </p>
          </div>
          <div className="bg-white rounded-2xl p-2.5 border border-slate-200/80">
            <p className="text-[11px] text-slate-500">ล็อก PIN</p>
            <p
              className={`text-xs font-bold mt-0.5 ${
                statusInfo.authEnabled ? 'text-emerald-600' : 'text-slate-500'
              }`}
            >
              {statusInfo.authEnabled ? 'เปิดใช้งาน' : 'ปิดอยู่'}
            </p>
          </div>
        </section>

        {/* 1. My Accounts (for automatic income/expense slip classification) */}
        <section className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-3 shadow-2xs">
          <div className="flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-emerald-600" />
            <h2 className="text-sm font-bold text-slate-900">
              บัญชีของฉัน (สำหรับแยกรับ/จ่ายจากสลิป)
            </h2>
          </div>
          <p className="text-xs text-slate-500 leading-relaxed">
            ใส่ชื่อและเลขบัญชีท้าย 4 ตัว (หรือพร้อมเพย์) ของคุณไว้ ระบบจะดูสลิปแล้วแยกให้อัตโนมัติว่า
            โอนออกเป็น <b>รายจ่าย</b>, รับเข้าเป็น <b>รายรับ</b> หรือโอนเข้าบัญชีตัวเอง
          </p>

          {accounts.length > 0 && (
            <div className="divide-y divide-slate-100 border border-slate-100 rounded-2xl overflow-hidden">
              {accounts.map((a) => (
                <div key={a.id} className="px-3 py-2.5 flex items-center justify-between bg-slate-50/50">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-800 truncate">
                      {a.label} {a.bank_name ? `(${a.bank_name})` : ''}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      {[a.account_name, a.account_number].filter(Boolean).join(' • ')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteAccount(a.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={handleAddAccount} className="space-y-2.5 pt-1">
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="ชื่อเรียก (เช่น K PLUS)"
                value={acctLabel}
                onChange={(e) => setAcctLabel(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
              <input
                type="text"
                placeholder="ธนาคาร (เช่น KBank)"
                value={acctBank}
                onChange={(e) => setAcctBank(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <input
              type="text"
              placeholder="ชื่อบนสลิป (เช่น สมชาย ใจดี หรือ SOMCHAI J)"
              value={acctName}
              onChange={(e) => setAcctName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <input
              type="text"
              placeholder="เลขบัญชีท้าย 4 ตัว / เบอร์พร้อมเพย์ (เช่น 1234)"
              value={acctNum}
              onChange={(e) => setAcctNum(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-bold flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> เพิ่มบัญชีของฉัน
            </button>
          </form>
        </section>

        {/* 2. Rollover Settings */}
        <section className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-3 shadow-2xs">
          <h2 className="text-sm font-bold text-slate-900">ตั้งค่ายกยอดเงินเหลือข้ามเดือน</h2>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleSaveRolloverSettings('positive_only')}
              className={`p-3 rounded-2xl border text-left transition ${
                settings.rollover_mode === 'positive_only'
                  ? 'border-emerald-600 bg-emerald-50'
                  : 'border-slate-200'
              }`}
            >
              <p className="text-xs font-bold text-slate-900">ยกเฉพาะเงินเหลือ</p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                เหลือ &gt; 0 บวกเดือนหน้า • ติดลบเริ่มใหม่ที่ ฿0
              </p>
            </button>
            <button
              type="button"
              onClick={() => handleSaveRolloverSettings('allow_negative')}
              className={`p-3 rounded-2xl border text-left transition ${
                settings.rollover_mode === 'allow_negative'
                  ? 'border-emerald-600 bg-emerald-50'
                  : 'border-slate-200'
              }`}
            >
              <p className="text-xs font-bold text-slate-900">ยกยอดจริงทั้งหมด</p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                ถ้าเดือนไหนติดลบ ยกไปหักลบเดือนถัดไปด้วย
              </p>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">
                ยอดเงินตั้งต้น (บาท)
              </label>
              <input
                type="number"
                step="0.01"
                inputMode="decimal"
                value={initialBalInput}
                onChange={(e) => setInitialBalInput(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">
                เริ่มตั้งแต่เดือน (ไม่บังคับ)
              </label>
              <input
                type="month"
                value={initialMonthInput}
                onChange={(e) => setInitialMonthInput(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleSaveRolloverSettings()}
            className="w-full py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold"
          >
            บันทึกยอดตั้งต้น
          </button>
        </section>

        {/* 3. Apple Shortcuts Setup (iOS) */}
        <section className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-3 shadow-2xs">
          <div className="flex items-center gap-2">
            <Smartphone className="w-5 h-5 text-sky-600" />
            <h2 className="text-sm font-bold text-slate-900">
              เชื่อมต่อ Apple Shortcuts (ส่งสลิปจาก iPhone ทันที)
            </h2>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            ใช้คำสั่งลัดบน iPhone เพื่อกด <b>Share รูปสลิป</b> จากแอปธนาคารหรือ LINE ส่งเข้าแอปนี้ได้ทันทีโดยไม่ต้องเปิดเว็บ:
          </p>

          <div className="flex items-center gap-2 bg-slate-100 rounded-xl p-2.5">
            <code className="text-[11px] text-slate-800 truncate flex-1">{shortcutUrl}</code>
            <button
              type="button"
              onClick={handleCopyShortcutUrl}
              className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-semibold flex items-center gap-1 shrink-0"
            >
              {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedUrl ? 'คัดลอกแล้ว' : 'คัดลอก'}
            </button>
          </div>

          <ol className="text-xs text-slate-600 space-y-1.5 list-decimal pl-4">
            <li>เปิดแอป <b>Shortcuts (คำสั่งลัด)</b> บน iPhone → กด <b>+</b> สร้างใหม่ชื่อ <b>บันทึกสลิป</b></li>
            <li>เปิด <b>Show in Share Sheet</b> (รับข้อมูลเป็น Images)</li>
            <li>เพิ่ม Action <b>Get Contents of URL</b> ใส่ URL ด้านบน, Method: <b>POST</b></li>
            <li>เพิ่ม Header: <code>Authorization</code> = <code>Bearer [SHORTCUT_TOKEN ของคุณ]</code></li>
            <li>Request Body: <b>Form</b> ชื่อฟิลด์ <code>image</code> = <b>Shortcut Input</b></li>
            <li>เพิ่ม <b>Get Dictionary Value</b> คีย์ <code>message</code> แล้วต่อด้วย <b>Show Notification</b></li>
          </ol>
        </section>

        {/* 4. Categories */}
        <section className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-3 shadow-2xs">
          <h2 className="text-sm font-bold text-slate-900">หมวดหมู่</h2>
          <form onSubmit={handleAddCategory} className="flex gap-2">
            <input
              type="text"
              value={catIcon}
              onChange={(e) => setCatIcon(e.target.value)}
              className="w-12 px-2 py-2 rounded-xl border border-slate-200 text-center text-sm"
              aria-label="ไอคอน"
            />
            <input
              type="text"
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="ชื่อหมวดใหม่..."
              className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <select
              value={catType}
              onChange={(e) => setCatType(e.target.value === 'income' ? 'income' : 'expense')}
              className="px-2.5 py-2 rounded-xl border border-slate-200 text-xs bg-white"
            >
              <option value="expense">รายจ่าย</option>
              <option value="income">รายรับ</option>
            </select>
            <button
              type="submit"
              className="px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold shrink-0"
            >
              เพิ่ม
            </button>
          </form>

          <div className="flex flex-wrap gap-1.5">
            {categories.map((c) => (
              <span
                key={c.id}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 text-xs text-slate-700"
              >
                <span>{c.icon}</span>
                <span>{c.name}</span>
                <button
                  type="button"
                  onClick={() => handleDeleteCategory(c.id)}
                  className="text-slate-400 hover:text-rose-600 ml-0.5"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        </section>

        {/* 5. Backup & Security */}
        <section className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-3 shadow-2xs">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            <h2 className="text-sm font-bold text-slate-900">สำรองข้อมูล &amp; ความปลอดภัย</h2>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <a
              href="/api/export?format=csv"
              className="py-2.5 px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 flex items-center justify-center gap-1.5"
            >
              <Download className="w-4 h-4" /> ส่งออก CSV (Excel)
            </a>
            <a
              href="/api/export?format=json"
              className="py-2.5 px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 flex items-center justify-center gap-1.5"
            >
              <Download className="w-4 h-4" /> สำรอง JSON
            </a>
          </div>

          <label className="w-full py-2.5 px-3 rounded-xl border border-dashed border-slate-300 text-xs font-semibold text-slate-600 flex items-center justify-center gap-1.5 cursor-pointer">
            <Upload className="w-4 h-4" /> กู้คืนข้อมูลจากไฟล์ JSON
            <input
              type="file"
              accept="application/json,.json"
              onChange={handleImportJson}
              className="hidden"
            />
          </label>

          {statusInfo.authEnabled && (
            <button
              type="button"
              onClick={handleLockApp}
              className="w-full py-2.5 rounded-xl bg-rose-50 text-rose-700 text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Lock className="w-4 h-4" /> ล็อกหน้าจอแอป (PIN)
            </button>
          )}
        </section>
      </div>
    </AppShell>
  );
}
