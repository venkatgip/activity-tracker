import type { ActivityDto, ProjectCounts, ProjectDto, TeamDto } from '@tracker/shared';
import type { Prisma } from '../generated/prisma/client.js';
import { isOverdue, isStale } from '../health/health.rules.js';
import { toFacts } from '../health/health.service.js';

export const activityInclude = {
  project: { select: { name: true } },
  assignee: { select: { name: true } },
} satisfies Prisma.ActivityInclude;
export type ActivityRow = Prisma.ActivityGetPayload<{ include: typeof activityInclude }>;

export function toActivityDto(a: ActivityRow, now = new Date()): ActivityDto {
  const facts = toFacts(a);
  return {
    id: a.id,
    projectId: a.projectId,
    projectName: a.project.name,
    milestoneId: a.milestoneId,
    title: a.title,
    description: a.description,
    status: a.status,
    priority: a.priority,
    assigneeId: a.assigneeId,
    assigneeName: a.assignee.name,
    dueDate: a.dueDate?.toISOString() ?? null,
    estimatedHours: a.estimatedHours?.toNumber() ?? null,
    loggedHours: a.loggedHours.toNumber(),
    blockedReason: a.blockedReason,
    startedAt: a.startedAt?.toISOString() ?? null,
    completedAt: a.completedAt?.toISOString() ?? null,
    lastUpdateAt: a.lastUpdateAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
    isOverdue: isOverdue(facts, now),
    isStale: isStale(facts, now),
  };
}

export const projectInclude = {
  team: { select: { name: true } },
  owner: { select: { name: true } },
} satisfies Prisma.ProjectInclude;
export type ProjectRow = Prisma.ProjectGetPayload<{ include: typeof projectInclude }>;

export function toProjectDto(p: ProjectRow, counts?: ProjectCounts): ProjectDto {
  return {
    id: p.id,
    name: p.name,
    description: p.description,
    status: p.status,
    teamId: p.teamId,
    teamName: p.team.name,
    ownerId: p.ownerId,
    ownerName: p.owner.name,
    startDate: p.startDate?.toISOString() ?? null,
    targetDate: p.targetDate?.toISOString() ?? null,
    health: p.health,
    healthReason: p.healthReason,
    progressPct: p.progressPct,
    archivedAt: p.archivedAt?.toISOString() ?? null,
    counts,
  };
}

export const teamInclude = {
  members: { include: { user: { select: { id: true, name: true, email: true, avatarUrl: true } } } },
  _count: { select: { projects: true } },
} satisfies Prisma.TeamInclude;
export type TeamRow = Prisma.TeamGetPayload<{ include: typeof teamInclude }>;

export function toTeamDto(t: TeamRow): TeamDto {
  return {
    id: t.id,
    name: t.name,
    description: t.description,
    projectCount: t._count.projects,
    members: t.members
      .map((m) => ({ userId: m.userId, role: m.role, user: m.user }))
      .sort((a, b) => a.user.name.localeCompare(b.user.name)),
  };
}
