'use client';

import type { ProjectDto } from '@tracker/shared';
import Link from 'next/link';
import { Card, HealthBadge, ProgressBar } from '@/components/ui';
import { fmtShort, PROJECT_STATUS_LABEL } from '@/lib/format';

export function ProjectCard({ project: p }: { project: ProjectDto }) {
  const c = p.counts;
  return (
    <Link href={`/projects/${p.id}`} className="block">
      <Card className="h-full transition hover:shadow-md">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate font-semibold text-slate-900">{p.name}</p>
            <p className="truncate text-xs text-slate-500">{p.teamName} · {p.ownerName}</p>
          </div>
          <HealthBadge health={p.health} />
        </div>
        <div className="mt-3 flex items-center gap-3">
          <ProgressBar pct={p.progressPct} />
          <span className="w-10 text-right text-sm font-medium text-slate-700">{p.progressPct}%</span>
        </div>
        {p.healthReason && <p className="mt-2 text-xs text-slate-500">{p.healthReason}</p>}
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
          <span>{PROJECT_STATUS_LABEL[p.status]}</span>
          {p.targetDate && <span>Target {fmtShort(p.targetDate)}</span>}
          {c && <span>{c.open} open</span>}
          {c && c.blocked > 0 && <span className="font-medium text-red-600">{c.blocked} blocked</span>}
          {c && c.overdue > 0 && <span className="font-medium text-amber-700">{c.overdue} overdue</span>}
        </div>
      </Card>
    </Link>
  );
}
