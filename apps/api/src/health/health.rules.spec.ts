import { describe, expect, it } from 'vitest';
import {
  computeCounts,
  computeHealth,
  computeProgress,
  isOverdue,
  isStale,
  workingDaysBetween,
  type ActivityFacts,
} from './health.rules.js';

const d = (iso: string) => new Date(iso);
const act = (over: Partial<ActivityFacts> = {}): ActivityFacts => ({
  status: 'IN_PROGRESS',
  dueDate: null,
  estimatedHours: null,
  lastUpdateAt: d('2026-12-10T09:00:00Z'),
  ...over,
});
const NOW = d('2026-12-11T09:00:00Z'); // Friday
const project = { status: 'ACTIVE' as const, targetDate: null };

describe('workingDaysBetween', () => {
  it('counts only weekdays', () => {
    // Fri -> Mon: Sat, Sun skipped, Mon counts = 1
    expect(workingDaysBetween(d('2026-12-11T10:00:00Z'), d('2026-12-14T10:00:00Z'))).toBe(1);
    // Mon -> Fri = 4
    expect(workingDaysBetween(d('2026-12-07T10:00:00Z'), d('2026-12-11T10:00:00Z'))).toBe(4);
    expect(workingDaysBetween(d('2026-12-11T10:00:00Z'), d('2026-12-11T18:00:00Z'))).toBe(0);
  });
});

describe('overdue and stale', () => {
  it('flags overdue only for open activities', () => {
    expect(isOverdue(act({ dueDate: d('2026-12-01') }), NOW)).toBe(true);
    expect(isOverdue(act({ dueDate: d('2026-12-01'), status: 'DONE' }), NOW)).toBe(false);
    expect(isOverdue(act({ dueDate: d('2026-12-30') }), NOW)).toBe(false);
  });
  it('flags stale after 3 working days without an update', () => {
    expect(isStale(act({ lastUpdateAt: d('2026-12-07T09:00:00Z') }), NOW)).toBe(true); // Mon -> Fri
    expect(isStale(act({ lastUpdateAt: d('2026-12-09T09:00:00Z') }), NOW)).toBe(false); // 2 days
    expect(isStale(act({ status: 'NOT_STARTED', lastUpdateAt: d('2026-11-01') }), NOW)).toBe(false);
  });
});

describe('computeProgress', () => {
  it('weights by estimated hours', () => {
    const list = [
      act({ status: 'DONE', estimatedHours: 6 }),
      act({ status: 'IN_PROGRESS', estimatedHours: 2 }),
      act({ status: 'CANCELLED', estimatedHours: 50 }),
    ];
    expect(computeProgress(list)).toBe(75);
  });
  it('falls back to counts when nothing is estimated', () => {
    expect(computeProgress([act({ status: 'DONE' }), act(), act(), act()])).toBe(25);
  });
  it('is 0 with no activities', () => {
    expect(computeProgress([])).toBe(0);
  });
});

describe('computeHealth', () => {
  it('is GREY without activities and for on-hold projects', () => {
    expect(computeHealth(project, [], NOW).health).toBe('GREY');
    expect(computeHealth({ ...project, status: 'ON_HOLD' }, [act()], NOW).health).toBe('GREY');
  });
  it('is GREEN when everything is on track', () => {
    const r = computeHealth(project, [act({ dueDate: d('2026-12-30') })], NOW);
    expect(r.health).toBe('GREEN');
  });
  it('is AMBER for an overdue activity', () => {
    const r = computeHealth(project, [act({ dueDate: d('2026-12-01'), lastUpdateAt: d('2026-12-10') })], NOW);
    expect(r.health).toBe('AMBER');
    expect(r.reason).toContain('overdue');
  });
  it('is RED for a blocker older than 3 days', () => {
    const r = computeHealth(project, [act({ status: 'BLOCKED', lastUpdateAt: d('2026-12-06T09:00:00Z') })], NOW);
    expect(r.health).toBe('RED');
  });
  it('does not turn RED for a fresh blocker', () => {
    const r = computeHealth(project, [act({ status: 'BLOCKED', lastUpdateAt: d('2026-12-10T12:00:00Z') })], NOW);
    expect(r.health).not.toBe('RED');
  });
  it('is RED when the target date passed and work remains', () => {
    const r = computeHealth({ status: 'ACTIVE', targetDate: d('2026-12-01') }, [act()], NOW);
    expect(r.health).toBe('RED');
    expect(r.reason).toContain('target date');
  });
  it('is GREEN for a completed project', () => {
    expect(computeHealth({ status: 'COMPLETED', targetDate: null }, [act({ status: 'DONE' })], NOW).health).toBe('GREEN');
  });
});

describe('computeCounts', () => {
  it('ignores cancelled work', () => {
    const c = computeCounts(
      [act({ status: 'DONE' }), act({ status: 'CANCELLED' }), act({ status: 'BLOCKED', lastUpdateAt: d('2026-12-10') })],
      NOW,
    );
    expect(c).toMatchObject({ total: 2, open: 1, done: 1, blocked: 1 });
  });
});
