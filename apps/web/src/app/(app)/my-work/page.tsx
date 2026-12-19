'use client';

import { STATUS_LABELS, type ActivityDto, type ActivityStatus } from '@tracker/shared';
import { useState } from 'react';
import { EmptyState, ErrorNote, PageHeader, Spinner, Stat } from '@/components/ui';
import { ActivityCard } from '@/features/activities/activity-card';
import { ActivityDrawer } from '@/features/activities/activity-drawer';
import { QuickUpdateSheet } from '@/features/activities/quick-update-sheet';
import { errorMessage } from '@/lib/api';
import { canUpdateStatus, useCan } from '@/lib/auth';
import { useMyWork } from '@/lib/hooks';

const ORDER: ActivityStatus[] = ['BLOCKED', 'IN_PROGRESS', 'IN_REVIEW', 'NOT_STARTED', 'ON_HOLD'];

export default function MyWorkPage() {
  const { me } = useCan();
  const { data, isLoading, error } = useMyWork();
  const [open, setOpen] = useState<string | null>(null);
  const [updating, setUpdating] = useState<ActivityDto | null>(null);

  if (isLoading) return <Spinner />;
  if (error) return <ErrorNote message={errorMessage(error)} />;
  const items = data ?? [];
  const overdue = items.filter((a) => a.isOverdue).length;
  const blocked = items.filter((a) => a.status === 'BLOCKED').length;
  const stale = items.filter((a) => a.isStale).length;

  return (
    <>
      <PageHeader title="My Work" subtitle={me ? `Hello ${me.name.split(' ')[0]}. Keep these up to date and everyone can see where things stand.` : undefined} />
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Open" value={items.length} />
        <Stat label="Overdue" value={overdue} tone={overdue ? 'red' : 'slate'} />
        <Stat label="Blocked" value={blocked} tone={blocked ? 'red' : 'slate'} />
        <Stat label="Need an update" value={stale} tone={stale ? 'amber' : 'slate'} />
      </div>

      {items.length === 0 ? (
        <EmptyState title="Nothing assigned to you" hint="When someone assigns you an activity it will appear here." />
      ) : (
        <div className="space-y-6">
          {ORDER.map((status) => {
            const list = items.filter((a) => a.status === status);
            if (list.length === 0) return null;
            return (
              <section key={status}>
                <h2 className="mb-2 text-sm font-semibold text-slate-600">
                  {STATUS_LABELS[status]} <span className="font-normal text-slate-400">({list.length})</span>
                </h2>
                <div className="grid gap-3 md:grid-cols-2">
                  {list.map((a) => (
                    <ActivityCard key={a.id} activity={a} showProject showAssignee={false} onOpen={(x) => setOpen(x.id)} onUpdate={canUpdateStatus(me, a) ? setUpdating : undefined} />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {open && <ActivityDrawer id={open} onClose={() => setOpen(null)} onUpdate={(a) => setUpdating(a)} />}
      {updating && <QuickUpdateSheet key={updating.id} activity={updating} onClose={() => setUpdating(null)} />}
    </>
  );
}
