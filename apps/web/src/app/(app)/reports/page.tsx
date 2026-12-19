'use client';

import { Download } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Card, ErrorNote, Field, PageHeader, Select, Spinner } from '@/components/ui';
import { errorMessage, qs } from '@/lib/api';
import { useOverview, useProjects, useUsers } from '@/lib/hooks';
import { HealthBadge } from '@/components/ui';

export default function ReportsPage() {
  const { data: projects } = useProjects();
  const { data: users } = useUsers();
  const overview = useOverview();
  const [projectId, setProjectId] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const href = `/api/v1/reports/export.csv${qs({ projectId, assigneeId })}`;

  return (
    <>
      <PageHeader title="Reports" subtitle="Export activities to a spreadsheet, or jump to a project, team or person." />
      <Card className="mb-6">
        <h2 className="mb-3 text-sm font-semibold text-slate-700">Export activities (CSV)</h2>
        <div className="grid gap-3 md:grid-cols-3">
          <Field label="Project">
            <Select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              <option value="">All projects</option>
              {projects?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </Field>
          <Field label="Person">
            <Select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
              <option value="">Everyone</option>
              {users?.filter((u) => u.isActive).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </Select>
          </Field>
          <div className="flex items-end">
            <a href={href} download className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-800"><Download size={16} /> Download CSV</a>
          </div>
        </div>
      </Card>

      <h2 className="mb-2 text-sm font-semibold text-slate-600">Project health summary</h2>
      {overview.isLoading && <Spinner />}
      {overview.error && <ErrorNote message={errorMessage(overview.error)} />}
      <Card className="overflow-x-auto !p-0">
        <table className="w-full min-w-[34rem] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr><th className="px-4 py-2">Project</th><th className="px-4 py-2">Team</th><th className="px-4 py-2">Health</th><th className="px-4 py-2 text-right">Progress</th><th className="px-4 py-2 text-right">Open</th><th className="px-4 py-2 text-right">Blocked</th><th className="px-4 py-2 text-right">Overdue</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {overview.data?.projects.map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-2 font-medium"><Link className="text-indigo-800 hover:underline" href={`/projects/${p.id}`}>{p.name}</Link></td>
                <td className="px-4 py-2 text-slate-600">{p.teamName}</td>
                <td className="px-4 py-2"><HealthBadge health={p.health} /></td>
                <td className="px-4 py-2 text-right">{p.progressPct}%</td>
                <td className="px-4 py-2 text-right">{p.counts?.open ?? 0}</td>
                <td className="px-4 py-2 text-right">{p.counts?.blocked ?? 0}</td>
                <td className="px-4 py-2 text-right">{p.counts?.overdue ?? 0}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}
