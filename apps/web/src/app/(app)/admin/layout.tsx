'use client';

import clsx from 'clsx';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

const TABS = [
  { href: '/admin/users', label: 'Users' },
  { href: '/admin/log', label: 'Activity log' },
];

export default function AdminLayout({ children }: { children: ReactNode }) {
  const path = usePathname();
  return (
    <>
      <nav className="mb-5 flex gap-1 border-b border-slate-200" aria-label="Admin sections">
        {TABS.map((t) => (
          <Link
            key={t.href}
            href={t.href}
            className={clsx(
              '-mb-px border-b-2 px-4 py-2 text-sm font-medium',
              path.startsWith(t.href) ? 'border-indigo-700 text-indigo-800' : 'border-transparent text-slate-500 hover:text-slate-800',
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {children}
    </>
  );
}
