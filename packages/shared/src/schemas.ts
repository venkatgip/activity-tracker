import { z } from 'zod';
import {
  ACTIVITY_STATUSES,
  PRIORITIES,
  PROJECT_STATUSES,
  TEAM_ROLES,
  USER_ROLES,
} from './enums.js';
import { requiresNote } from './state-machine.js';

const id = z.string().min(1).max(64);
const optionalDate = z.coerce.date().nullable().optional();

// ---------- auth ----------
export const devLoginSchema = z.object({ email: z.email() });

// ---------- users ----------
export const createUserSchema = z.object({
  email: z.email().transform((e) => e.toLowerCase()),
  name: z.string().trim().min(1).max(120),
  role: z.enum(USER_ROLES).default('MEMBER'),
});
export const updateUserSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  role: z.enum(USER_ROLES).optional(),
  isActive: z.boolean().optional(),
  timezone: z.string().max(64).optional(),
});

// ---------- teams ----------
export const createTeamSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().max(1000).nullable().optional(),
});
export const updateTeamSchema = createTeamSchema.partial();
export const setTeamMembersSchema = z.object({
  members: z.array(z.object({ userId: id, role: z.enum(TEAM_ROLES).default('MEMBER') })).max(500),
});

// ---------- projects ----------
export const createProjectSchema = z.object({
  name: z.string().trim().min(1).max(200),
  description: z.string().max(4000).nullable().optional(),
  teamId: id,
  ownerId: id,
  status: z.enum(PROJECT_STATUSES).default('PLANNING'),
  startDate: optionalDate,
  targetDate: optionalDate,
});
export const updateProjectSchema = createProjectSchema.partial();

export const createMilestoneSchema = z.object({
  name: z.string().trim().min(1).max(200),
  dueDate: z.coerce.date(),
});
export const updateMilestoneSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  dueDate: z.coerce.date().optional(),
  done: z.boolean().optional(),
});

// ---------- activities ----------
export const createActivitySchema = z.object({
  projectId: id,
  milestoneId: id.nullable().optional(),
  title: z.string().trim().min(1).max(200),
  description: z.string().max(4000).nullable().optional(),
  assigneeId: id,
  priority: z.enum(PRIORITIES).default('MEDIUM'),
  dueDate: optionalDate,
  estimatedHours: z.number().positive().max(1000).nullable().optional(),
});

/** `updatedAt` is the value the client loaded; the API answers 409 if it has changed since. */
export const updateActivitySchema = z.object({
  updatedAt: z.coerce.date(),
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().max(4000).nullable().optional(),
  assigneeId: id.optional(),
  milestoneId: id.nullable().optional(),
  priority: z.enum(PRIORITIES).optional(),
  dueDate: optionalDate,
  estimatedHours: z.number().positive().max(1000).nullable().optional(),
});

export const updateStatusSchema = z
  .object({
    toStatus: z.enum(ACTIVITY_STATUSES),
    note: z.string().trim().max(1000).optional(),
    hoursLogged: z.number().positive().max(24).optional(),
  })
  .refine((d) => !requiresNote(d.toStatus) || !!d.note, {
    message: 'A reason is required when blocking',
    path: ['note'],
  });

export const createCommentSchema = z.object({ body: z.string().trim().min(1).max(2000) });

const bool = z.enum(['true', 'false']).transform((v) => v === 'true');
export const listActivitiesQuerySchema = z.object({
  projectId: id.optional(),
  assigneeId: id.optional(),
  status: z.enum(ACTIVITY_STATUSES).optional(),
  open: bool.optional(),
  overdue: bool.optional(),
  stale: bool.optional(),
  take: z.coerce.number().int().min(1).max(500).default(200),
  skip: z.coerce.number().int().min(0).default(0),
});

// ---------- notifications ----------
export const markReadSchema = z.object({
  ids: z.array(id).max(200).optional(),
  all: z.boolean().optional(),
});
export const pushSubscriptionSchema = z.object({
  endpoint: z.url(),
  keys: z.object({ p256dh: z.string().min(1), auth: z.string().min(1) }),
});

// ---------- activity log (audit) ----------
export const listAuditQuerySchema = z.object({
  actorId: id.optional(),
  entity: z.string().max(40).optional(),
  action: z.string().max(40).optional(),
  projectId: id.optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  q: z.string().trim().max(100).optional(),
  take: z.coerce.number().int().min(1).max(200).default(50),
  skip: z.coerce.number().int().min(0).default(0),
});
export type ListAuditQuery = z.infer<typeof listAuditQuerySchema>;

export type UpdateStatusInput = z.infer<typeof updateStatusSchema>;
export type CreateActivityInput = z.infer<typeof createActivitySchema>;
export type UpdateActivityInput = z.infer<typeof updateActivitySchema>;
export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;
export type CreateTeamInput = z.infer<typeof createTeamSchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type ListActivitiesQuery = z.infer<typeof listActivitiesQuerySchema>;
