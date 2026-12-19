'use client';

import { ACTIVITY_STATUSES, STATUS_LABELS, type ActivityDto } from '@tracker/shared';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { Card, ErrorNote, PageHeader, Spinner, Stat } from '@/components/ui';
import { ActivityCard } from '@/features/activities/activity-card';
import { ActivityDrawer } from '@/features/activities/activity-drawer';
import { QuickUpdateSheet } from '@/features/activities/quick-update-sheet';
import { errorMessage } from '@/lib/api';
import { canUpdateStatus, useCan } from '@/lib/auth';
import { fmtShort, title } from '@/lib/format';
import { usePersonReport } from '@/lib/hooks';

export default function PersonPage() {
  const { userId } = useParams<{ userId: string }>();
  const { me } = useCan();
  const { data, isLoading, error } = usePersonReport(userId);
  const [open, setOpen] = useState<string | null>(null);
  const [updating, setUpdating] = useState<ActivityDto | null>(null);

  if (isLoading) return <Spinner />;
  if (error) return <ErrorNote message={errorMessage(error)} />;
  if (!data) return null;
  const maxWeek = Math.max(1, ...data.completedByWeek.map((w) => w.count));

  return (
    <>
      <PageHeader title={data.user.name} subtitle={`${title(data.user.role)} · ${data.user.email}`} />
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Open" value={data.open.length} />
        <Stat label="Overdue" value={data.overdue} tone={data.overdue ? 'red' : 'slate'} />
        <Stat label="No recent update" value={data.stale} tone={data.stale ? 'amber' : 'slate'} />
        <Stat label="Done, last 30 days" value={data.completedLast30Days} tone="green" />
      </div>

      <div className="mb-6 grid gap-4 md:grid-cols-2">
        <Card>
          <h2 className="mb-3 text-sm font-semibold text-slate-600">By status</h2>
          <ul className="space-y-1.5 text-sm">
            {ACTIVITY_STATUSES.map((s) => (
              <li key={s} className="flex justify-between"><span className="text-slate-600">{STATUS_LABELS[s]}</span><span className="font-medium">{data.byStatus[s]}</span></li>
            ))}
          </ul>
        </Card>
        <Card>
          <h2 className="mb-3 text-sm font-semibold text-slate-600">Completed per week</h2>
          <div className="flex h-32 items-end gap-2" role="img" aria-label="Activities completed per week, last 8 weeks">
            {data.completedByWeek.map((w) => (
              <div key={w.weekStart} className="flex flex-1 flex-col items-center justify-end gap-1">
                <span className="text-xs text-slate-500">{w.count || ''}</span>
                <div className="w-full rounded-t bg-indigo-600" style={{ height: `${Math.max(w.count ? 6 : 2, (w.count / maxWeek) * 90)}%`, opacity: w.count ? 1 : 0.2 }} />
                <span className="text-[10px] text-slate-400">{fmtShort(w.weekStart)}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <h2 className="mb-2 text-sm font-semibold text-slate-600">Open work ({data.open.length})</h2>
      {data.open.length === 0 ? (
        <p className="text-sm text-slate-500">Nothing open.</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {data.open.map((a) => (
            <ActivityCard key={a.id} activity={a} showProject showAssignee={false} onOpen={(x) => setOpen(x.id)} onUpdate={canUpdateStatus(me, a) ? setUpdating : undefined} />
          ))}
        </div>
      )}
      {open && <ActivityDrawer id={open} onClose={() => setOpen(null)} onUpdate={(a) => setUpdating(a)} />}
      {updating && <QuickUpdateSheet key={updating.id} activity={updating} onClose={() => setUpdating(null)} />}
    </>
  );
}
