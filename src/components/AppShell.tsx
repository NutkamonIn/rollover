'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BarChart3, Home, Plus, Settings } from 'lucide-react';
import { PinGate } from './PinGate';

interface AuthState {
  checked: boolean;
  authEnabled: boolean;
  authenticated: boolean;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [auth, setAuth] = useState<AuthState>({
    checked: false,
    authEnabled: false,
    authenticated: true,
  });

  const checkAuth = async () => {
    try {
      const res = await fetch('/api/auth/status', { cache: 'no-store' });
      const data = await res.json();
      setAuth({
        checked: true,
        authEnabled: Boolean(data.authEnabled),
        authenticated: Boolean(data.authenticated),
      });
    } catch {
      setAuth({ checked: true, authEnabled: false, authenticated: true });
    }
  };

  useEffect(() => {
    checkAuth();
  }, []);

  if (!auth.checked) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-emerald-600 animate-pulse" />
          <p className="text-sm text-slate-500">กำลังโหลดข้อมูล...</p>
        </div>
      </div>
    );
  }

  if (auth.authEnabled && !auth.authenticated) {
    return <PinGate onSuccess={checkAuth} />;
  }

  const navItems = [
    { href: '/', label: 'ภาพรวม', icon: Home },
    { href: '/add', label: 'เพิ่ม/สลิป', icon: Plus, isCenter: true },
    { href: '/stats', label: 'สรุปผล', icon: BarChart3 },
    { href: '/settings', label: 'ตั้งค่า', icon: Settings },
  ];

  return (
    <div className="min-h-dvh bg-slate-50 flex flex-col">
      <main className="flex-1 w-full max-w-lg mx-auto pb-28">{children}</main>

      {/* iOS Bottom Tab Bar */}
      <nav
        aria-label="เมนูหลัก"
        className="fixed bottom-0 inset-x-0 z-40 bg-white/90 backdrop-blur-lg border-t border-slate-200/80 pb-safe"
      >
        <div className="max-w-lg mx-auto grid grid-cols-4 items-center h-16 px-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === '/'
                ? pathname === '/'
                : pathname.startsWith(item.href);

            if (item.isCenter) {
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex flex-col items-center justify-center -mt-4 group"
                >
                  <span
                    className={`w-12 h-12 rounded-2xl flex items-center justify-center shadow-lg transition ${
                      active
                        ? 'bg-emerald-700 text-white shadow-emerald-600/30'
                        : 'bg-emerald-600 text-white shadow-emerald-600/25 group-active:scale-95'
                    }`}
                  >
                    <Icon className="w-6 h-6" strokeWidth={2.5} />
                  </span>
                  <span
                    className={`text-[11px] mt-1 font-medium ${
                      active ? 'text-emerald-700' : 'text-slate-600'
                    }`}
                  >
                    {item.label}
                  </span>
                </Link>
              );
            }

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center py-1 transition ${
                  active ? 'text-emerald-600' : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 1.9} />
                <span className="text-[11px] mt-1 font-medium">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
