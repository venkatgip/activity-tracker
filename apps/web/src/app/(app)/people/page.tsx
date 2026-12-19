'use client';

import Link from 'next/link';
import { Card, ErrorNote, PageHeader, Spinner } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import { title } from '@/lib/format';
import { useUsers } from '@/lib/hooks';

export default function PeoplePage() {
  const { data, isLoading, error } = useUsers();
  return (
    <>
      <PageHeader title="People" subtitle="Open a person to see their progress." />
      {isLoading && <Spinner />}
      {error && <ErrorNote message={errorMessage(error)} />}
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {data?.filter((u) => u.isActive).map((u) => (
          <Link key={u.id} href={`/people/${u.id}`}>
            <Card className="flex items-center gap-3 transition hover:shadow-md">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-100 font-semibold text-indigo-800">{u.name.charAt(0).toUpperCase()}</span>
              <div className="min-w-0">
                <p className="truncate font-medium text-slate-900">{u.name}</p>
                <p className="truncate text-xs text-slate-500">{title(u.role)} · {u.email}</p>
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}
