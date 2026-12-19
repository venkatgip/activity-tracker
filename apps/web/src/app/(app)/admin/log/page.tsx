'use client';

import { ChevronLeft, ChevronRight, Download, Search } from 'lucide-react';
import Link from 'next/link';
import { Fragment, useState } from 'react';
import { Badge, Button, Card, ErrorNote, Field, Input, PageHeader, Select, Spinner } from '@/components/ui';
import { errorMessage, qs } from '@/lib/api';
import { useCan } from '@/lib/auth';
import { fmtDateTime, title } from '@/lib/format';
import { useAudit, useUsers, type AuditFilters } from '@/lib/hooks';

const PAGE = 50;
const ENTITIES = ['Activity', 'Comment', 'Project', 'Milestone', 'Team', 'User', 'Session', 'Report'];
const ACTIONS = ['CREATE', 'UPDATE', 'STATUS', 'REASSIGN', 'COMMENT', 'ARCHIVE', 'DELETE', 'ROLE_CHANGE', 'ACTIVE_CHANGE', 'MEMBERS_SET', 'LOGIN', 'LOGOUT', 'LOGIN_DENIED', 'EXPORT'];

const TONE: Record<string, string> = {
  STATUS: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  CREATE: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  DELETE: 'bg-red-50 text-red-700 ring-red-200',
  ARCHIVE: 'bg-red-50 text-red-700 ring-red-200',
  LOGIN_DENIED: 'bg-red-50 text-red-700 ring-red-200',
  LOGIN: 'bg-slate-100 text-slate-700 ring-slate-200',
  LOGOUT: 'bg-slate-100 text-slate-700 ring-slate-200',
  EXPORT: 'bg-amber-50 text-amber-800 ring-amber-200',
};

type Draft = { from: string; to: string; actorId: string; entity: string; action: string; q: string };
const EMPTY: Draft = { from: '', to: '', actorId: '', entity: '', action: '', q: '' };

/** Local-day boundaries, sent as ISO instants. */
const dayStart = (d: string) => (d ? new Date(`${d}T00:00:00`).toISOString() : undefined);
const dayEnd = (d: string) => (d ? new Date(`${d}T23:59:59.999`).toISOString() : undefined);

function toFilters(d: Draft): AuditFilters {
  return { from: dayStart(d.from), to: dayEnd(d.to), actorId: d.actorId || undefined, entity: d.entity || undefined, action: d.action || undefined, q: d.q || undefined };
}

function formatDiff(diff: Record<string, unknown>): string[] {
  const show = (v: unknown) => (v === null || v === undefined || v === '' ? '(empty)' : String(v).length > 80 ? `${String(v).slice(0, 80)}...` : String(v));
  return Object.entries(diff).map(([k, v]) => (Array.isArray(v) && v.length === 2 ? `${k}: ${show(v[0])}  →  ${show(v[1])}` : `${k}: ${show(v)}`));
}

export default function ActivityLogPage() {
  const { me, admin } = useCan();
  const { data: users } = useUsers();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [applied, setApplied] = useState<Draft>(EMPTY);
  const [skip, setSkip] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const filters = { ...toFilters(applied), take: PAGE, skip };
  const { data, isLoading, isFetching, error } = useAudit(filters);

  if (!me) return <Spinner />;
  if (!admin) return <ErrorNote message="Only administrators can see the activity log." />;

  const set = (k: keyof Draft) => (e: { target: { value: string } }) => setDraft((d) => ({ ...d, [k]: e.target.value }));
  const apply = () => {
    setSkip(0);
    setApplied(draft);
  };
  const total = data?.total ?? 0;
  const csvHref = `/api/v1/audit/export.csv${qs(toFilters(applied))}`;

  return (
    <>
      <PageHeader
        title="Activity log"
        subtitle="Everything people do in the tracker: sign-ins, creates, edits, status changes, comments and exports. Read-only."
        actions={
          <a href={csvHref} download className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-medium text-slate-800 ring-1 ring-slate-300 hover:bg-slate-50">
            <Download size={16} /> Export CSV
          </a>
        }
      />

      <Card className="mb-5">
        <form
          className="grid gap-3 md:grid-cols-6"
          onSubmit={(e) => {
            e.preventDefault();
            apply();
          }}
        >
          <Field label="From"><Input type="date" value={draft.from} onChange={set('from')} /></Field>
          <Field label="To"><Input type="date" value={draft.to} onChange={set('to')} /></Field>
          <Field label="Person">
            <Select value={draft.actorId} onChange={set('actorId')}>
              <option value="">Everyone</option>
              {users?.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </Select>
          </Field>
          <Field label="Type">
            <Select value={draft.entity} onChange={set('entity')}>
              <option value="">All</option>
              {ENTITIES.map((x) => <option key={x} value={x}>{x}</option>)}
            </Select>
          </Field>
          <Field label="Action">
            <Select value={draft.action} onChange={set('action')}>
              <option value="">All</option>
              {ACTIONS.map((x) => <option key={x} value={x}>{title(x)}</option>)}
            </Select>
          </Field>
          <Field label="Search text">
            <Input value={draft.q} onChange={set('q')} placeholder="e.g. blocked" maxLength={100} />
          </Field>
          <div className="flex gap-2 md:col-span-6">
            <Button type="submit"><Search size={16} /> Apply filters</Button>
            <Button type="button" variant="ghost" onClick={() => { setDraft(EMPTY); setApplied(EMPTY); setSkip(0); }}>Clear</Button>
          </div>
        </form>
      </Card>

      {isLoading && <Spinner />}
      {error && <ErrorNote message={errorMessage(error)} />}
      {data && (
        <>
          <Card className="overflow-x-auto !p-0">
            <table className="w-full min-w-[46rem] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2">When</th>
                  <th className="px-4 py-2">Who</th>
                  <th className="px-4 py-2">What happened</th>
                  <th className="px-4 py-2">Project</th>
                  <th className="px-4 py-2">IP address</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.length === 0 && (
                  <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">Nothing matches these filters.</td></tr>
                )}
                {data.items.map((e) => {
                  const details = e.diff ? formatDiff(e.diff) : [];
                  return (
                    <Fragment key={e.id}>
                      <tr className={details.length ? 'cursor-pointer hover:bg-slate-50' : ''} onClick={() => details.length && setOpen(open === e.id ? null : e.id)}>
                        <td className="whitespace-nowrap px-4 py-2 text-slate-600">{fmtDateTime(e.at)}</td>
                        <td className="whitespace-nowrap px-4 py-2 font-medium">{e.actorName ?? <span className="text-slate-400">Not signed in</span>}</td>
                        <td className="px-4 py-2">
                          <Badge className={`mr-2 ${TONE[e.action] ?? 'bg-slate-100 text-slate-700 ring-slate-200'}`}>{title(e.action)}</Badge>
                          {e.summary ?? `${e.entity} ${e.entityId}`}
                          {details.length > 0 && <span className="ml-2 text-xs text-indigo-700">{open === e.id ? 'hide details' : 'details'}</span>}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2">
                          {e.projectId && e.projectName ? <Link className="text-indigo-800 hover:underline" href={`/projects/${e.projectId}`} onClick={(ev) => ev.stopPropagation()}>{e.projectName}</Link> : <span className="text-slate-300">-</span>}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2 text-slate-500">{e.ip ?? '-'}</td>
                      </tr>
                      {open === e.id && details.length > 0 && (
                        <tr className="bg-slate-50">
                          <td />
                          <td colSpan={4} className="px-4 py-2">
                            <ul className="space-y-0.5 font-mono text-xs text-slate-700">
                              {details.map((line) => <li key={line}>{line}</li>)}
                            </ul>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </Card>

          <div className="mt-3 flex items-center justify-between text-sm text-slate-600">
            <span>{total === 0 ? 'No entries' : `Showing ${skip + 1}-${Math.min(skip + PAGE, total)} of ${total}`}{isFetching ? ' (updating...)' : ''}</span>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" disabled={skip === 0} onClick={() => setSkip(Math.max(0, skip - PAGE))}><ChevronLeft size={14} /> Newer</Button>
              <Button size="sm" variant="secondary" disabled={skip + PAGE >= total} onClick={() => setSkip(skip + PAGE)}>Older <ChevronRight size={14} /></Button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
