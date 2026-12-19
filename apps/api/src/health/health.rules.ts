import {
  HEALTH_DEFAULTS,
  isClosed,
  type ActivityStatus,
  type Health,
  type ProjectCounts,
  type ProjectStatus,
} from '@tracker/shared';

/** The minimum facts the rules need. Pure functions: no database, easy to unit test. */
export interface ActivityFacts {
  status: ActivityStatus;
  dueDate: Date | null;
  estimatedHours: number | null;
  lastUpdateAt: Date;
}

export interface RuleOptions {
  staleWorkingDays: number;
  blockedRedDays: number;
}

export const DEFAULT_RULES: RuleOptions = {
  staleWorkingDays: HEALTH_DEFAULTS.staleWorkingDays,
  blockedRedDays: HEALTH_DEFAULTS.blockedRedDays,
};

const DAY_MS = 24 * 60 * 60 * 1000;
const startOfUtcDay = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());

/** Weekdays (Mon-Fri, UTC) that have begun after `from`, up to and including `to`'s day. */
export function workingDaysBetween(from: Date, to: Date): number {
  const end = startOfUtcDay(to);
  let day = startOfUtcDay(from) + DAY_MS;
  let count = 0;
  while (day <= end) {
    const dow = new Date(day).getUTCDay();
    if (dow !== 0 && dow !== 6) count++;
    day += DAY_MS;
  }
  return count;
}

export const isOverdue = (a: ActivityFacts, now: Date): boolean =>
  !isClosed(a.status) && a.dueDate !== null && a.dueDate.getTime() < now.getTime();

export const isStale = (a: ActivityFacts, now: Date, o: RuleOptions = DEFAULT_RULES): boolean =>
  (a.status === 'IN_PROGRESS' || a.status === 'BLOCKED') &&
  workingDaysBetween(a.lastUpdateAt, now) >= o.staleWorkingDays;

/** A blocker is "old" when it has not moved for more than blockedRedDays calendar days. */
export const isOldBlocker = (a: ActivityFacts, now: Date, o: RuleOptions = DEFAULT_RULES): boolean =>
  a.status === 'BLOCKED' && now.getTime() - a.lastUpdateAt.getTime() > o.blockedRedDays * DAY_MS;

export function computeCounts(
  activities: ActivityFacts[],
  now: Date,
  o: RuleOptions = DEFAULT_RULES,
): ProjectCounts {
  const live = activities.filter((a) => a.status !== 'CANCELLED');
  return {
    total: live.length,
    open: live.filter((a) => !isClosed(a.status)).length,
    done: live.filter((a) => a.status === 'DONE').length,
    blocked: live.filter((a) => a.status === 'BLOCKED').length,
    overdue: live.filter((a) => isOverdue(a, now)).length,
    stale: live.filter((a) => isStale(a, now, o)).length,
  };
}

/**
 * Progress = estimated hours of DONE work / estimated hours of all non-cancelled work.
 * Activities without an estimate count as the average estimate; with no estimates at all,
 * every activity counts equally.
 */
export function computeProgress(activities: ActivityFacts[]): number {
  const live = activities.filter((a) => a.status !== 'CANCELLED');
  if (live.length === 0) return 0;
  const estimates = live.map((a) => a.estimatedHours).filter((h): h is number => h !== null && h > 0);
  const fallback = estimates.length ? estimates.reduce((s, h) => s + h, 0) / estimates.length : 1;
  const weight = (a: ActivityFacts) => (a.estimatedHours && a.estimatedHours > 0 ? a.estimatedHours : fallback);
  const total = live.reduce((s, a) => s + weight(a), 0);
  const done = live.filter((a) => a.status === 'DONE').reduce((s, a) => s + weight(a), 0);
  return total === 0 ? 0 : Math.round((done / total) * 100);
}

export interface HealthResult {
  health: Health;
  reason: string;
  progressPct: number;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 *  RED   : a blocker older than blockedRedDays, or the target date has passed while under 100%.
 *  AMBER : any overdue or stale activity.
 *  GREEN : everything else.  GREY: not enough data (no activities, on hold, cancelled).
 */
export function computeHealth(
  project: { status: ProjectStatus; targetDate: Date | null },
  activities: ActivityFacts[],
  now: Date,
  o: RuleOptions = DEFAULT_RULES,
): HealthResult {
  const progressPct = computeProgress(activities);
  if (project.status === 'CANCELLED') return { health: 'GREY', reason: 'Project cancelled', progressPct };
  if (project.status === 'COMPLETED') return { health: 'GREEN', reason: 'Project completed', progressPct };
  if (project.status === 'ON_HOLD') return { health: 'GREY', reason: 'Project on hold', progressPct };

  const live = activities.filter((a) => a.status !== 'CANCELLED');
  if (live.length === 0) return { health: 'GREY', reason: 'No activities yet', progressPct: 0 };

  const oldBlockers = live.filter((a) => isOldBlocker(a, now, o)).length;
  const targetPassed =
    project.targetDate !== null && project.targetDate.getTime() < now.getTime() && progressPct < 100;

  if (oldBlockers > 0 || targetPassed) {
    const reasons: string[] = [];
    if (oldBlockers > 0) reasons.push(`${plural(oldBlockers, 'blocker')} older than ${o.blockedRedDays} days`);
    if (targetPassed) reasons.push('target date has passed');
    return { health: 'RED', reason: reasons.join('; '), progressPct };
  }

  const overdue = live.filter((a) => isOverdue(a, now)).length;
  const stale = live.filter((a) => isStale(a, now, o)).length;
  if (overdue > 0 || stale > 0) {
    const reasons: string[] = [];
    if (overdue > 0) reasons.push(`${plural(overdue, 'overdue activity')}`.replace('activitys', 'activities'));
    if (stale > 0) reasons.push(`${plural(stale, 'stale activity')}`.replace('activitys', 'activities'));
    return { health: 'AMBER', reason: reasons.join('; '), progressPct };
  }

  return { health: 'GREEN', reason: 'On track', progressPct };
}
