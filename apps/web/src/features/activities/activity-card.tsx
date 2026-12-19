'use client';

import type { ActivityDto } from '@tracker/shared';
import { AlertTriangle, Clock, User } from 'lucide-react';
import clsx from 'clsx';
import { Badge, Button, StatusBadge } from '@/components/ui';
import { dueLabel, PRIORITY_STYLE, title } from '@/lib/format';

export function ActivityCard({
  activity: a,
  onOpen,
  onUpdate,
  showProject = false,
  showAssignee = true,
  compact = false,
}: {
  activity: ActivityDto;
  onOpen: (a: ActivityDto) => void;
  onUpdate?: (a: ActivityDto) => void;
  showProject?: boolean;
  showAssignee?: boolean;
  compact?: boolean;
}) {
  const due = dueLabel(a.dueDate);
  const closed = a.status === 'DONE' || a.status === 'CANCELLED';
  return (
    <div className={clsx('rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-200', a.status === 'BLOCKED' && 'ring-red-200')}>
      <button type="button" onClick={() => onOpen(a)} className="block w-full text-left">
        <div className="flex items-start justify-between gap-2">
          <p className={clsx('font-medium text-slate-900', closed && 'text-slate-500 line-through')}>{a.title}</p>
          {!compact && <StatusBadge status={a.status} />}
        </div>
        {showProject && <p className="mt-0.5 text-xs text-slate-500">{a.projectName}</p>}
        {a.status === 'BLOCKED' && a.blockedReason && (
          <p className="mt-1.5 flex items-start gap-1 text-sm text-red-700">
            <AlertTriangle size={14} className="mt-0.5 shrink-0" /> {a.blockedReason}
          </p>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
          {due && !closed && <span className={clsx('flex items-center gap-1', a.isOverdue && 'font-medium text-red-600')}><Clock size={12} /> {due}</span>}
          {showAssignee && (
            <span className="flex items-center gap-1">
              <User size={12} /> {a.assigneeName}
            </span>
          )}
          <span className={PRIORITY_STYLE[a.priority]}>{title(a.priority)}</span>
          {a.estimatedHours !== null && (
            <span>
              {a.loggedHours}/{a.estimatedHours} h
            </span>
          )}
          {a.isStale && <Badge className="bg-amber-50 text-amber-800 ring-amber-200">No recent update</Badge>}
        </div>
      </button>
      {onUpdate && a.status !== 'CANCELLED' && (
        <div className="mt-3">
          <Button size="sm" variant="secondary" onClick={() => onUpdate(a)}>
            Update status
          </Button>
        </div>
      )}
    </div>
  );
}
