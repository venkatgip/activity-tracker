'use client';

import type { ActivityDto, TeamRole } from '@tracker/shared';
import { TEAM_ROLES } from '@tracker/shared';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { Button, Card, ErrorNote, PageHeader, Select, Sheet, Spinner } from '@/components/ui';
import { ActivityCard } from '@/features/activities/activity-card';
import { ActivityDrawer } from '@/features/activities/activity-drawer';
import { QuickUpdateSheet } from '@/features/activities/quick-update-sheet';
import { errorMessage } from '@/lib/api';
import { canUpdateStatus, useCan } from '@/lib/auth';
import { title } from '@/lib/format';
import { useSetMembers, useTeam, useTeamReport, useUsers } from '@/lib/hooks';

export default function TeamPage() {
  const { teamId } = useParams<{ teamId: string }>();
  const { me, manage } = useCan();
  const team = useTeam(teamId);
  const report = useTeamReport(teamId);
  const users = useUsers();
  const setMembers = useSetMembers();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Record<string, TeamRole | ''>>({});
  const [error, setError] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [updating, setUpdating] = useState<ActivityDto | null>(null);

  if (team.isLoading || report.isLoading) return <Spinner />;
  if (team.error) return <ErrorNote message={errorMessage(team.error)} />;
  if (!team.data || !report.data) return null;
  const maxOpen = Math.max(1, ...report.data.workload.map((w) => w.open));

  const startEdit = () => {
    setDraft(Object.fromEntries(team.data!.members.map((m) => [m.userId, m.role])));
    setError('');
    setEditing(true);
  };

  return (
    <>
      <PageHeader title={team.data.name} subtitle={`${team.data.members.length} members · ${team.data.projectCount} projects`} actions={manage && <Button variant="secondary" onClick={startEdit}>Manage members</Button>} />

      <h2 className="mb-2 text-sm font-semibold text-slate-600">Workload</h2>
      <Card className="!p-0">
        <ul className="divide-y divide-slate-100">
          {report.data.workload.map((w) => (
            <li key={w.userId} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
              <Link href={`/people/${w.userId}`} className="w-40 truncate font-medium text-indigo-800 hover:underline">{w.name}</Link>
              <div className="h-2 min-w-24 flex-1 overflow-hidden rounded-full bg-slate-200">
                <div className="h-full rounded-full bg-indigo-600" style={{ width: `${(w.open / maxOpen) * 100}%` }} />
              </div>
              <span className="text-sm text-slate-700">{w.open} open</span>
              <span className={`text-sm ${w.blocked ? 'font-medium text-red-600' : 'text-slate-400'}`}>{w.blocked} blocked</span>
              <span className={`text-sm ${w.overdue ? 'font-medium text-amber-700' : 'text-slate-400'}`}>{w.overdue} overdue</span>
              <span className="text-sm text-slate-400">{w.done} done</span>
            </li>
          ))}
          {report.data.workload.length === 0 && <li className="px-4 py-3 text-sm text-slate-500">No members yet.</li>}
        </ul>
      </Card>

      <h2 className="mb-2 mt-6 text-sm font-semibold text-slate-600">Blockers ({report.data.blocked.length})</h2>
      {report.data.blocked.length === 0 ? (
        <p className="text-sm text-slate-500">No blocked activities.</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {report.data.blocked.map((a) => (
            <ActivityCard key={a.id} activity={a} showProject onOpen={(x) => setOpen(x.id)} onUpdate={canUpdateStatus(me, a) ? setUpdating : undefined} />
          ))}
        </div>
      )}

      <Sheet open={editing} onClose={() => setEditing(false)} title="Team members">
        <div className="space-y-3">
          <ul className="max-h-96 space-y-2 overflow-y-auto">
            {users.data?.filter((u) => u.isActive).map((u) => (
              <li key={u.id} className="flex items-center gap-3">
                <input type="checkbox" className="h-4 w-4 accent-indigo-700" id={`m-${u.id}`} checked={u.id in draft} onChange={(e) => setDraft((d) => { const n = { ...d }; if (e.target.checked) n[u.id] = 'MEMBER'; else delete n[u.id]; return n; })} />
                <label htmlFor={`m-${u.id}`} className="flex-1 text-sm">{u.name}</label>
                {u.id in draft && (
                  <Select className="!w-28 !py-1.5" value={draft[u.id]} onChange={(e) => setDraft((d) => ({ ...d, [u.id]: e.target.value as TeamRole }))} aria-label={`Role of ${u.name}`}>
                    {TEAM_ROLES.map((r) => <option key={r} value={r}>{title(r)}</option>)}
                  </Select>
                )}
              </li>
            ))}
          </ul>
          {error && <ErrorNote message={error} />}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
            <Button
              disabled={setMembers.isPending}
              onClick={() => setMembers.mutate({ id: teamId, members: Object.entries(draft).map(([userId, role]) => ({ userId, role: (role || 'MEMBER') as TeamRole })) }, { onSuccess: () => setEditing(false), onError: (e) => setError(errorMessage(e)) })}
            >
              Save members
            </Button>
          </div>
        </div>
      </Sheet>

      {open && <ActivityDrawer id={open} onClose={() => setOpen(null)} onUpdate={(a) => setUpdating(a)} />}
      {updating && <QuickUpdateSheet key={updating.id} activity={updating} onClose={() => setUpdating(null)} />}
    </>
  );
}
