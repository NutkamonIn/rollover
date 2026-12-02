'use client';

import { useState } from 'react';
import { Delete, Lock } from 'lucide-react';

interface PinGateProps {
  onSuccess: () => void;
}

export function PinGate({ onSuccess }: PinGateProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleDigit = (digit: string) => {
    if (loading || pin.length >= 6) return;
    setError('');
    setPin((prev) => prev + digit);
  };

  const handleBackspace = () => {
    if (loading) return;
    setError('');
    setPin((prev) => prev.slice(0, -1));
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!pin || loading) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || 'รหัส PIN ไม่ถูกต้อง');
        setPin('');
        return;
      }
      onSuccess();
    } catch {
      setError('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้');
    } finally {
      setLoading(false);
    }
  };

  const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <div className="min-h-dvh bg-gradient-to-b from-emerald-600 to-teal-800 text-white flex flex-col items-center justify-center px-6 pt-safe pb-safe">
      <div className="w-full max-w-xs flex flex-col items-center">
        <div className="w-16 h-16 rounded-2xl bg-white/15 backdrop-blur flex items-center justify-center mb-4 shadow-lg">
          <Lock className="w-8 h-8 text-white" />
        </div>
        <h1 className="text-xl font-bold tracking-tight">จดเงิน • Rollover</h1>
        <p className="text-sm text-emerald-100 mt-1">ใส่รหัส PIN เพื่อปลดล็อก</p>

        {/* PIN dots */}
        <div className="flex items-center gap-3 my-6 h-8">
          {Array.from({ length: Math.max(4, pin.length) }).map((_, idx) => (
            <div
              key={idx}
              className={`w-3.5 h-3.5 rounded-full transition-all ${
                idx < pin.length ? 'bg-white scale-110' : 'bg-white/30'
              }`}
            />
          ))}
        </div>

        {error && (
          <p className="text-xs bg-rose-500/90 text-white px-3 py-1.5 rounded-full mb-4">
            {error}
          </p>
        )}

        {/* Numeric keypad */}
        <div className="grid grid-cols-3 gap-3.5 w-full max-w-[260px]">
          {digits.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => handleDigit(d)}
              className="h-16 rounded-2xl bg-white/15 active:bg-white/30 text-2xl font-semibold transition flex items-center justify-center"
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={handleBackspace}
            aria-label="ลบ"
            className="h-16 rounded-2xl bg-white/10 active:bg-white/25 flex items-center justify-center transition"
          >
            <Delete className="w-6 h-6" />
          </button>
          <button
            type="button"
            onClick={() => handleDigit('0')}
            className="h-16 rounded-2xl bg-white/15 active:bg-white/30 text-2xl font-semibold transition flex items-center justify-center"
          >
            0
          </button>
          <button
            type="button"
            onClick={() => handleSubmit()}
            disabled={!pin || loading}
            className="h-16 rounded-2xl bg-white text-emerald-700 font-bold text-sm active:scale-95 disabled:opacity-40 transition flex items-center justify-center shadow"
          >
            {loading ? '...' : 'ตกลง'}
          </button>
        </div>
      </div>
    </div>
  );
}
