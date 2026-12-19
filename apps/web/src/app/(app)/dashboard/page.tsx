'use client';

import { HEALTHS, type ActivityDto } from '@tracker/shared';
import { useState } from 'react';
import { Card, EmptyState, ErrorNote, PageHeader, Spinner } from '@/components/ui';
import { ActivityCard } from '@/features/activities/activity-card';
import { ActivityDrawer } from '@/features/activities/activity-drawer';
import { QuickUpdateSheet } from '@/features/activities/quick-update-sheet';
import { ProjectCard } from '@/features/projects/project-card';
import { errorMessage } from '@/lib/api';
import { canUpdateStatus, useCan } from '@/lib/auth';
import { HEALTH_STYLE } from '@/lib/format';
import { useOverview } from '@/lib/hooks';
import clsx from 'clsx';

export default function DashboardPage() {
  const { me } = useCan();
  const { data, isLoading, error } = useOverview();
  const [open, setOpen] = useState<string | null>(null);
  const [updating, setUpdating] = useState<ActivityDto | null>(null);

  if (isLoading) return <Spinner />;
  if (error) return <ErrorNote message={errorMessage(error)} />;
  if (!data) return null;

  return (
    <>
      <PageHeader title="Dashboard" subtitle="Every active project by health, and the work that needs attention." />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {HEALTHS.map((h) => (
          <Card key={h} className="!p-3">
            <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-slate-500">
              <span className={clsx('h-2.5 w-2.5 rounded-full', HEALTH_STYLE[h].dot)} /> {HEALTH_STYLE[h].label}
            </p>
            <p className="mt-1 text-2xl font-semibold text-slate-900">{data.projectsByHealth[h]}</p>
          </Card>
        ))}
      </div>

      <h2 className="mb-2 text-sm font-semibold text-slate-600">Projects (worst first)</h2>
      {data.projects.length === 0 ? (
        <EmptyState title="No active projects yet" hint="Create a project from the Projects page." />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {data.projects.map((p) => (
            <ProjectCard key={p.id} project={p} />
          ))}
        </div>
      )}

      <h2 className="mb-2 mt-8 text-sm font-semibold text-slate-600">Needs attention ({data.attention.length})</h2>
      {data.attention.length === 0 ? (
        <p className="text-sm text-slate-500">Nothing is blocked, overdue or waiting for an update.</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {data.attention.map((a) => (
            <ActivityCard key={a.id} activity={a} showProject onOpen={(x) => setOpen(x.id)} onUpdate={canUpdateStatus(me, a) ? setUpdating : undefined} />
          ))}
        </div>
      )}

      {open && <ActivityDrawer id={open} onClose={() => setOpen(null)} onUpdate={(a) => setUpdating(a)} />}
      {updating && <QuickUpdateSheet key={updating.id} activity={updating} onClose={() => setUpdating(null)} />}
    </>
  );
}
