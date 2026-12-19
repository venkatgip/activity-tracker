import type { ActivityStatus } from './enums.js';

/** Allowed status transitions. Enforced by the API; used by the UI to show valid choices. */
export const TRANSITIONS: Record<ActivityStatus, readonly ActivityStatus[]> = {
  NOT_STARTED: ['IN_PROGRESS', 'ON_HOLD', 'CANCELLED'],
  IN_PROGRESS: ['BLOCKED', 'IN_REVIEW', 'DONE', 'ON_HOLD', 'CANCELLED'],
  BLOCKED: ['IN_PROGRESS', 'CANCELLED'],
  IN_REVIEW: ['IN_PROGRESS', 'DONE'],
  ON_HOLD: ['IN_PROGRESS', 'CANCELLED'],
  DONE: ['IN_PROGRESS'], // reopen
  CANCELLED: [],
};

export const allowedNext = (from: ActivityStatus): readonly ActivityStatus[] => TRANSITIONS[from];

export const canTransition = (from: ActivityStatus, to: ActivityStatus): boolean =>
  TRANSITIONS[from].includes(to);

/** A note (reason) is mandatory when blocking, so blocker reports are always meaningful. */
export const requiresNote = (to: ActivityStatus): boolean => to === 'BLOCKED';

export const STATUS_LABELS: Record<ActivityStatus, string> = {
  NOT_STARTED: 'Not started',
  IN_PROGRESS: 'In progress',
  BLOCKED: 'Blocked',
  IN_REVIEW: 'In review',
  DONE: 'Done',
  ON_HOLD: 'On hold',
  CANCELLED: 'Cancelled',
};
