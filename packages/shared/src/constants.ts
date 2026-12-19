/** Default thresholds for the health engine. May move to Admin settings later. */
export const HEALTH_DEFAULTS = {
  /** An in-progress or blocked activity with no update for this many working days is "stale". */
  staleWorkingDays: 3,
  /** A blocker older than this many calendar days turns the project RED. */
  blockedRedDays: 3,
  /** Due-soon reminders are sent this many hours before the due date. */
  dueSoonHours: 24,
} as const;

export const SESSION_COOKIE = 'at_session';
export const CSRF_HEADER = 'x-requested-with';
export const CSRF_VALUE = 'tracker';
export const API_PREFIX = '/api/v1';
