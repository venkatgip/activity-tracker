'use client';

import { useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { BarChart3, CheckSquare, FolderKanban, LayoutDashboard, LogOut, ShieldCheck, Users, UserRound } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { OfflineBanner } from '@/components/offline-banner';
import { Spinner } from '@/components/ui';
import { NotificationBell } from '@/features/notifications/bell';
import { ApiError, api } from '@/lib/api';
import { useMe } from '@/lib/hooks';
import { clearOfflineCache } from '@/lib/push';

const NAV = [
  { href: '/my-work', label: 'My Work', icon: CheckSquare },
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/projects', label: 'Projects', icon: FolderKanban },
  { href: '/teams', label: 'Teams', icon: Users },
  { href: '/reports', label: 'Reports', icon: BarChart3 },
];

export default function AppLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const qc = useQueryClient();
  const { data: me, error, isLoading } = useMe();
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    if (error instanceof ApiError && error.status === 401) router.replace('/login');
  }, [error, router]);

  if (isLoading || !me) {
    return error && !(error instanceof ApiError && error.status === 401) ? (
      <p className="p-8 text-center text-slate-600">Cannot reach the server. Check your connection and refresh.</p>
    ) : (
      <Spinner />
    );
  }

  const signOut = async () => {
    await api.post('/auth/logout').catch(() => undefined);
    clearOfflineCache();
    qc.clear();
    router.replace('/login');
  };
  const active = (href: string) => path === href || path.startsWith(`${href}/`);

  return (
    <div className="min-h-screen md:flex">
      {/* Desktop sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-slate-200 bg-white md:flex">
        <div className="flex items-center gap-2 px-5 py-5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-900 text-white">✓</div>
          <span className="font-semibold text-slate-900">Activity Tracker</span>
        </div>
        <nav className="flex-1 space-y-1 px-3">
          {[...NAV, { href: '/people', label: 'People', icon: UserRound }, ...(me.role === 'ADMIN' ? [{ href: '/admin/users', label: 'Admin', icon: ShieldCheck }] : [])].map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className={clsx('flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium', active(href) ? 'bg-indigo-50 text-indigo-800' : 'text-slate-600 hover:bg-slate-100')}>
              <Icon size={18} /> {label}
            </Link>
          ))}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <OfflineBanner />
        <header className="safe-top sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-2 backdrop-blur">
          <span className="font-semibold text-slate-900 md:hidden">Activity Tracker</span>
          <span className="hidden md:block" />
          <div className="flex items-center gap-1">
            <NotificationBell />
            <div className="relative">
              <button onClick={() => setMenu((m) => !m)} aria-label="Account menu" className="flex items-center gap-2 rounded-lg p-1.5 hover:bg-slate-100">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-100 text-sm font-semibold text-indigo-800">{me.name.charAt(0).toUpperCase()}</span>
              </button>
              {menu && (
                <div className="absolute right-0 z-40 mt-2 w-56 rounded-xl bg-white p-1 shadow-xl ring-1 ring-slate-200" onClick={() => setMenu(false)}>
                  <div className="px-3 py-2">
                    <p className="text-sm font-medium text-slate-900">{me.name}</p>
                    <p className="truncate text-xs text-slate-500">{me.email}</p>
                    <p className="mt-0.5 text-xs capitalize text-slate-400">{me.role.toLowerCase()}</p>
                  </div>
                  <Link href={`/people/${me.id}`} className="block rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">My progress</Link>
                  <Link href="/people" className="block rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">People</Link>
                  {me.role === 'ADMIN' && <Link href="/admin/users" className="block rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">Admin</Link>}
                  <button onClick={signOut} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50"><LogOut size={14} /> Sign out</button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-5 md:pb-10">{children}</main>
      </div>

      {/* Mobile bottom navigation */}
      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 flex border-t border-slate-200 bg-white md:hidden" aria-label="Main">
        {NAV.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className={clsx('flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-medium', active(href) ? 'text-indigo-800' : 'text-slate-500')}>
            <Icon size={20} /> {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
