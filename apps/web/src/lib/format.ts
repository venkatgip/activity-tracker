import type { ActivityStatus, Health, Priority, ProjectStatus } from '@tracker/shared';

const dateFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const shortFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' });

export const fmtDate = (iso: string | null | undefined) => (iso ? dateFmt.format(new Date(iso)) : '-');
const dateTimeFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
export const fmtDateTime = (iso: string) => dateTimeFmt.format(new Date(iso));
export const fmtShort = (iso: string | null | undefined) => (iso ? shortFmt.format(new Date(iso)) : '-');

export function relTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.round(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} h ago`;
  const days = Math.round(hrs / 24);
  return days === 1 ? 'yesterday' : `${days} days ago`;
}

/** "Due in 3 days", "Due today", "2 days overdue" */
export function dueLabel(iso: string | null): string | null {
  if (!iso) return null;
  const days = Math.round((new Date(iso).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400000);
  if (days === 0) return 'Due today';
  if (days === 1) return 'Due tomorrow';
  if (days > 1) return `Due in ${days} days`;
  return days === -1 ? '1 day overdue' : `${-days} days overdue`;
}

export const STATUS_STYLE: Record<ActivityStatus, string> = {
  NOT_STARTED: 'bg-slate-100 text-slate-700 ring-slate-200',
  IN_PROGRESS: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  BLOCKED: 'bg-red-50 text-red-700 ring-red-200',
  IN_REVIEW: 'bg-amber-50 text-amber-800 ring-amber-200',
  DONE: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  ON_HOLD: 'bg-stone-100 text-stone-600 ring-stone-200',
  CANCELLED: 'bg-stone-100 text-stone-500 ring-stone-200',
};

export const HEALTH_STYLE: Record<Health, { badge: string; dot: string; label: string }> = {
  GREEN: { badge: 'bg-emerald-50 text-emerald-700 ring-emerald-200', dot: 'bg-emerald-500', label: 'On track' },
  AMBER: { badge: 'bg-amber-50 text-amber-800 ring-amber-200', dot: 'bg-amber-500', label: 'At risk' },
  RED: { badge: 'bg-red-50 text-red-700 ring-red-200', dot: 'bg-red-500', label: 'Off track' },
  GREY: { badge: 'bg-slate-100 text-slate-600 ring-slate-200', dot: 'bg-slate-400', label: 'No data' },
};

export const PRIORITY_STYLE: Record<Priority, string> = {
  LOW: 'text-slate-500',
  MEDIUM: 'text-slate-600',
  HIGH: 'text-orange-600',
  URGENT: 'text-red-600',
};

export const PROJECT_STATUS_LABEL: Record<ProjectStatus, string> = {
  PLANNING: 'Planning',
  ACTIVE: 'Active',
  ON_HOLD: 'On hold',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
};

export const title = (s: string) => s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, ' ');

/** <input type="date"> value -> ISO string at noon UTC (avoids off-by-one day across timezones). */
export const dateInputToIso = (v: string) => (v ? new Date(`${v}T12:00:00Z`).toISOString() : null);
export const isoToDateInput = (iso: string | null) => (iso ? iso.slice(0, 10) : '');
