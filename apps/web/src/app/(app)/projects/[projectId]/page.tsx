'use client';

import { PROJECT_STATUSES, STATUS_LABELS, type ActivityDto, type ActivityStatus, type ProjectStatus } from '@tracker/shared';
import clsx from 'clsx';
import { Archive, CalendarDays, Plus } from 'lucide-react';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button, Card, ErrorNote, HealthBadge, Input, PageHeader, ProgressBar, Select, Spinner, Stat } from '@/components/ui';
import { ActivityCard } from '@/features/activities/activity-card';
import { ActivityDrawer } from '@/features/activities/activity-drawer';
import { NewActivitySheet } from '@/features/activities/new-activity-sheet';
import { QuickUpdateSheet } from '@/features/activities/quick-update-sheet';
import { errorMessage } from '@/lib/api';
import { canUpdateStatus, useCan } from '@/lib/auth';
import { dateInputToIso, fmtDate, PROJECT_STATUS_LABEL, STATUS_STYLE } from '@/lib/format';
import { useArchiveProject, useCreateMilestone, useProjectActivities, useProjectReport, useToggleMilestone, useUpdateProject } from '@/lib/hooks';

const MAIN: ActivityStatus[] = ['NOT_STARTED', 'IN_PROGRESS', 'BLOCKED', 'IN_REVIEW', 'DONE'];

export default function ProjectPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const router = useRouter();
  const { me, manage, write } = useCan();
  const report = useProjectReport(projectId);
  const acts = useProjectActivities(projectId);
  const updateProject = useUpdateProject();
  const archive = useArchiveProject();
  const addMilestone = useCreateMilestone();
  const toggleMilestone = useToggleMilestone();

  const [open, setOpen] = useState<string | null>(null);
  const [updating, setUpdating] = useState<ActivityDto | null>(null);
  const [adding, setAdding] = useState(false);
  const [ms, setMs] = useState({ name: '', date: '' });
  const [error, setError] = useState('');

  if (report.isLoading || acts.isLoading) return <Spinner />;
  if (report.error) return <ErrorNote message={errorMessage(report.error)} />;
  const r = report.data;
  if (!r) return null;
  const p = r.project;
  const list = acts.data ?? [];
  const extra = (['ON_HOLD', 'CANCELLED'] as ActivityStatus[]).filter((s) => list.some((a) => a.status === s));

  const column = (s: ActivityStatus) => (
    <div key={s} className="min-w-72 flex-1 md:min-w-0">
      <div className={clsx('mb-2 flex items-center justify-between rounded-lg px-3 py-1.5 text-sm font-medium ring-1', STATUS_STYLE[s])}>
        <span>{STATUS_LABELS[s]}</span>
        <span>{list.filter((a) => a.status === s).length}</span>
      </div>
      <div className="space-y-2">
        {list.filter((a) => a.status === s).map((a) => (
          <ActivityCard key={a.id} activity={a} compact onOpen={(x) => setOpen(x.id)} onUpdate={canUpdateStatus(me, a) ? setUpdating : undefined} />
        ))}
      </div>
    </div>
  );

  return (
    <>
      <PageHeader
        title={p.name}
        subtitle={`${p.teamName} · owner ${p.ownerName}`}
        actions={
          <>
            {write && <Button onClick={() => setAdding(true)}><Plus size={16} /> Add activity</Button>}
            {manage && (
              <Button
                variant="secondary"
                onClick={() => {
                  if (window.confirm('Archive this project? It will be hidden from lists.')) archive.mutate(p.id, { onSuccess: () => router.replace('/projects') });
                }}
              >
                <Archive size={16} /> Archive
              </Button>
            )}
          </>
        }
      />
      {error && <div className="mb-3"><ErrorNote message={error} /></div>}

      <Card className="mb-5">
        <div className="flex flex-wrap items-center gap-3">
          <HealthBadge health={p.health} />
          {p.healthReason && <span className="text-sm text-slate-600">{p.healthReason}</span>}
          {manage ? (
            <Select
              className="ml-auto !w-auto"
              value={p.status}
              aria-label="Project status"
              onChange={(e) => updateProject.mutate({ id: p.id, body: { status: e.target.value } }, { onError: (er) => setError(errorMessage(er)) })}
            >
              {PROJECT_STATUSES.map((s) => <option key={s} value={s}>{PROJECT_STATUS_LABEL[s as ProjectStatus]}</option>)}
            </Select>
          ) : (
            <span className="ml-auto text-sm text-slate-500">{PROJECT_STATUS_LABEL[p.status]}</span>
          )}
        </div>
        <div className="mt-4 flex items-center gap-3">
          <ProgressBar pct={p.progressPct} />
          <span className="w-12 text-right font-semibold">{p.progressPct}%</span>
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-sm text-slate-500"><CalendarDays size={14} /> {fmtDate(p.startDate)} to {fmtDate(p.targetDate)}</p>
        {p.description && <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700">{p.description}</p>}
      </Card>

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Activities" value={p.counts?.total ?? 0} />
        <Stat label="Open" value={p.counts?.open ?? 0} />
        <Stat label="Blocked" value={p.counts?.blocked ?? 0} tone={p.counts?.blocked ? 'red' : 'slate'} />
        <Stat label="Overdue" value={p.counts?.overdue ?? 0} tone={p.counts?.overdue ? 'red' : 'slate'} />
        <Stat label="No recent update" value={p.counts?.stale ?? 0} tone={p.counts?.stale ? 'amber' : 'slate'} />
      </div>

      <section className="mb-6">
        <h2 className="mb-2 text-sm font-semibold text-slate-600">Milestones</h2>
        <Card className="!p-0">
          <ul className="divide-y divide-slate-100">
            {r.milestones.length === 0 && <li className="px-4 py-3 text-sm text-slate-500">No milestones yet.</li>}
            {r.milestones.map((m) => (
              <li key={m.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <input type="checkbox" className="h-4 w-4 accent-indigo-700" checked={!!m.doneAt} disabled={!manage} aria-label={`Mark ${m.name} done`} onChange={(e) => toggleMilestone.mutate({ id: m.id, done: e.target.checked })} />
                <span className={clsx('flex-1', m.doneAt && 'text-slate-400 line-through')}>{m.name}</span>
                <span className={clsx('text-slate-500', !m.doneAt && new Date(m.dueDate) < new Date() && 'font-medium text-red-600')}>{fmtDate(m.dueDate)}</span>
              </li>
            ))}
          </ul>
          {manage && (
            <form
              className="flex flex-wrap gap-2 border-t border-slate-100 p-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (!ms.name.trim() || !ms.date) return;
                addMilestone.mutate({ projectId: p.id, name: ms.name.trim(), dueDate: dateInputToIso(ms.date)! }, { onSuccess: () => setMs({ name: '', date: '' }), onError: (er) => setError(errorMessage(er)) });
              }}
            >
              <Input className="min-w-40 flex-1" placeholder="New milestone" value={ms.name} onChange={(e) => setMs({ ...ms, name: e.target.value })} maxLength={200} />
              <Input className="!w-40" type="date" value={ms.date} onChange={(e) => setMs({ ...ms, date: e.target.value })} />
              <Button type="submit" variant="secondary" disabled={!ms.name.trim() || !ms.date}>Add</Button>
            </form>
          )}
        </Card>
      </section>

      <h2 className="mb-2 text-sm font-semibold text-slate-600">Activities</h2>
      <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-3 md:mx-0 md:grid md:grid-cols-5 md:overflow-visible md:px-0">{MAIN.map(column)}</div>
      {extra.length > 0 && <div className="mt-4 grid gap-3 md:grid-cols-5">{extra.map(column)}</div>}

      {open && <ActivityDrawer id={open} onClose={() => setOpen(null)} onUpdate={(a) => setUpdating(a)} />}
      {updating && <QuickUpdateSheet key={updating.id} activity={updating} onClose={() => setUpdating(null)} />}
      {adding && <NewActivitySheet projectId={p.id} milestones={r.milestones} onClose={() => setAdding(false)} />}
    </>
  );
}
