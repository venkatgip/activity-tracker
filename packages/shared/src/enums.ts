// Mirrors the Prisma enums in apps/api/prisma/schema.prisma.
// Defined here as const arrays so the web app never imports Prisma.

export const USER_ROLES = ['ADMIN', 'MANAGER', 'MEMBER', 'VIEWER'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const TEAM_ROLES = ['LEAD', 'MEMBER'] as const;
export type TeamRole = (typeof TEAM_ROLES)[number];

export const PROJECT_STATUSES = ['PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'CANCELLED'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const HEALTHS = ['GREEN', 'AMBER', 'RED', 'GREY'] as const;
export type Health = (typeof HEALTHS)[number];

export const ACTIVITY_STATUSES = [
  'NOT_STARTED',
  'IN_PROGRESS',
  'BLOCKED',
  'IN_REVIEW',
  'DONE',
  'ON_HOLD',
  'CANCELLED',
] as const;
export type ActivityStatus = (typeof ACTIVITY_STATUSES)[number];

export const CLOSED_STATUSES: readonly ActivityStatus[] = ['DONE', 'CANCELLED'];
export const isClosed = (s: ActivityStatus) => CLOSED_STATUSES.includes(s);

export const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const;
export type Priority = (typeof PRIORITIES)[number];

export const NOTIFICATION_TYPES = [
  'ASSIGNED',
  'STATUS_CHANGED',
  'BLOCKED',
  'DUE_SOON',
  'OVERDUE',
  'STALE',
  'MENTION',
  'DAILY_DIGEST',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];
