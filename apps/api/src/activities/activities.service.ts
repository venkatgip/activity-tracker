import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  canTransition,
  HEALTH_DEFAULTS,
  STATUS_LABELS,
  type ActivityDetailDto,
  type ActivityDto,
  type ActivityUpdateDto,
  type CommentDto,
  type CreateActivityInput,
  type ListActivitiesQuery,
  type UpdateActivityInput,
  type UpdateStatusInput,
  type UserDto,
} from '@tracker/shared';
import { AuditService } from '../common/audit.service.js';
import { diffFields } from '../common/diff.js';
import { activityInclude, toActivityDto } from '../common/mappers.js';
import type { Prisma } from '../generated/prisma/client.js';
import { HealthService } from '../health/health.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

const isManager = (u: UserDto) => u.role === 'ADMIN' || u.role === 'MANAGER';
const ymd = (d = new Date()) => d.toISOString().slice(0, 10);
const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class ActivitiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly health: HealthService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  // ---------- reads ----------
  async list(q: ListActivitiesQuery): Promise<ActivityDto[]> {
    const now = new Date();
    const where: Prisma.ActivityWhereInput = {};
    if (q.projectId) where.projectId = q.projectId;
    if (q.assigneeId) where.assigneeId = q.assigneeId;
    if (q.status) {
      where.status = q.status;
    } else if (q.stale) {
      where.status = { in: ['IN_PROGRESS', 'BLOCKED'] };
      // 3 working days is at least 3 calendar days, so this is a safe superset; exact check below.
      where.lastUpdateAt = { lt: new Date(now.getTime() - HEALTH_DEFAULTS.staleWorkingDays * DAY_MS) };
    } else if (q.open || q.overdue) {
      where.status = { notIn: ['DONE', 'CANCELLED'] };
    }
    if (q.overdue) where.dueDate = { lt: now };

    const rows = await this.prisma.activity.findMany({
      where,
      include: activityInclude,
      orderBy: [{ dueDate: { sort: 'asc', nulls: 'last' } }, { updatedAt: 'desc' }],
      ...(q.stale ? {} : { skip: q.skip, take: q.take }),
    });
    let dtos = rows.map((r) => toActivityDto(r, now));
    if (q.stale) dtos = dtos.filter((d) => d.isStale).slice(q.skip, q.skip + q.take);
    return dtos;
  }

  async get(id: string): Promise<ActivityDetailDto> {
    const row = await this.prisma.activity.findUnique({
      where: { id },
      include: {
        ...activityInclude,
        updates: { orderBy: { createdAt: 'desc' }, include: { author: { select: { name: true } } } },
        comments: { orderBy: { createdAt: 'asc' }, include: { author: { select: { name: true } } } },
      },
    });
    if (!row) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Activity not found' });
    const updates: ActivityUpdateDto[] = row.updates.map((u) => ({
      id: u.id,
      authorName: u.author.name,
      fromStatus: u.fromStatus,
      toStatus: u.toStatus,
      note: u.note,
      hoursLogged: u.hoursLogged?.toNumber() ?? null,
      createdAt: u.createdAt.toISOString(),
    }));
    const comments: CommentDto[] = row.comments.map((c) => ({
      id: c.id,
      authorName: c.author.name,
      body: c.body,
      createdAt: c.createdAt.toISOString(),
    }));
    return { ...toActivityDto(row), updates, comments };
  }

  async history(id: string): Promise<ActivityUpdateDto[]> {
    return (await this.get(id)).updates;
  }

  // ---------- writes ----------
  async create(dto: CreateActivityInput, actor: UserDto): Promise<ActivityDto> {
    const project = await this.prisma.project.findUnique({
      where: { id: dto.projectId },
      select: { id: true, name: true, teamId: true, archivedAt: true },
    });
    if (!project || project.archivedAt) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Project not found' });

    if (actor.role === 'MEMBER') {
      const member = await this.prisma.teamMember.findUnique({
        where: { teamId_userId: { teamId: project.teamId, userId: actor.id } },
      });
      if (!member) {
        throw new ForbiddenException({ code: 'FORBIDDEN', message: 'You can only add activities to your own team\'s projects' });
      }
    }
    const assignee = await this.prisma.user.findFirst({ where: { id: dto.assigneeId, isActive: true }, select: { id: true } });
    if (!assignee) throw new BadRequestException({ code: 'UNKNOWN_USER', message: 'Assignee does not exist or is inactive' });
    if (dto.milestoneId) {
      const ms = await this.prisma.milestone.findFirst({ where: { id: dto.milestoneId, projectId: dto.projectId }, select: { id: true } });
      if (!ms) throw new BadRequestException({ code: 'UNKNOWN_MILESTONE', message: 'Milestone does not belong to this project' });
    }

    const row = await this.prisma.activity.create({
      data: {
        projectId: dto.projectId,
        milestoneId: dto.milestoneId ?? null,
        title: dto.title,
        description: dto.description ?? null,
        assigneeId: dto.assigneeId,
        createdById: actor.id,
        priority: dto.priority,
        dueDate: dto.dueDate ?? null,
        estimatedHours: dto.estimatedHours ?? null,
      },
      include: activityInclude,
    });
    await this.audit.log({
      actor,
      entity: 'Activity',
      entityId: row.id,
      action: 'CREATE',
      projectId: row.projectId,
      summary: `${actor.name} created "${row.title}" in ${row.project.name}, assigned to ${row.assignee.name}`,
    });
    await this.health.recalculateProject(row.projectId);
    if (row.assigneeId !== actor.id) {
      await this.notifications.notify([
        {
          userId: row.assigneeId,
          type: 'ASSIGNED',
          title: `New activity: ${row.title}`,
          body: `${actor.name} assigned you in ${project.name}`,
          link: `/projects/${row.projectId}`,
        },
      ]);
    }
    return toActivityDto(row);
  }

  async update(id: string, dto: UpdateActivityInput, actor: UserDto): Promise<ActivityDto> {
    const existing = await this.prisma.activity.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Activity not found' });
    if (!isManager(actor) && actor.id !== existing.assigneeId && actor.id !== existing.createdById) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Only the assignee, creator or a manager can edit this activity' });
    }
    if (dto.assigneeId && dto.assigneeId !== existing.assigneeId) {
      if (!isManager(actor) && actor.id !== existing.createdById) {
        throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Only the creator or a manager can reassign' });
      }
      const ok = await this.prisma.user.findFirst({ where: { id: dto.assigneeId, isActive: true }, select: { id: true } });
      if (!ok) throw new BadRequestException({ code: 'UNKNOWN_USER', message: 'Assignee does not exist or is inactive' });
    }
    if (dto.milestoneId) {
      const ms = await this.prisma.milestone.findFirst({ where: { id: dto.milestoneId, projectId: existing.projectId }, select: { id: true } });
      if (!ms) throw new BadRequestException({ code: 'UNKNOWN_MILESTONE', message: 'Milestone does not belong to this project' });
    }

    const { updatedAt, ...changes } = dto;
    // Atomic optimistic lock: only update if nobody changed the row since the client loaded it.
    const result = await this.prisma.activity.updateMany({ where: { id, updatedAt }, data: changes });
    if (result.count === 0) {
      throw new ConflictException({ code: 'STALE_EDIT', message: 'This activity was changed by someone else. Reload and try again.' });
    }
    const row = await this.prisma.activity.findUniqueOrThrow({ where: { id }, include: activityInclude });
    const diff = diffFields(existing as unknown as Record<string, unknown>, changes);
    await this.audit.log({
      actor,
      entity: 'Activity',
      entityId: id,
      action: diff.assigneeId ? 'REASSIGN' : 'UPDATE',
      projectId: row.projectId,
      summary: `${actor.name} edited "${row.title}" (${Object.keys(diff).join(', ') || 'no changes'})`,
      diff,
    });
    await this.health.recalculateProject(row.projectId);
    if (dto.assigneeId && dto.assigneeId !== existing.assigneeId && dto.assigneeId !== actor.id) {
      await this.notifications.notify([
        {
          userId: dto.assigneeId,
          type: 'ASSIGNED',
          title: `Assigned to you: ${row.title}`,
          body: `${actor.name} reassigned this activity`,
          link: `/projects/${row.projectId}`,
        },
      ]);
    }
    return toActivityDto(row);
  }

  /** The most important write: a status change with history, in one transaction. */
  async applyStatus(id: string, dto: UpdateStatusInput, actor: UserDto): Promise<ActivityDto> {
    const act = await this.prisma.activity.findUnique({
      where: { id },
      include: { project: { select: { ownerId: true, name: true, teamId: true } } },
    });
    if (!act) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Activity not found' });
    if (!isManager(actor) && actor.id !== act.assigneeId) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Only the assignee or a manager can change the status' });
    }
    if (!canTransition(act.status, dto.toStatus)) {
      throw new BadRequestException({
        code: 'INVALID_TRANSITION',
        message: `Cannot move from ${act.status} to ${dto.toStatus}`,
      });
    }

    const now = new Date();
    const to = dto.toStatus;
    const data: Prisma.ActivityUpdateInput = {
      status: to,
      lastUpdateAt: now,
      blockedReason: to === 'BLOCKED' ? (dto.note ?? null) : null,
    };
    if (to === 'IN_PROGRESS' && !act.startedAt) data.startedAt = now;
    if (to === 'DONE') data.completedAt = now;
    else if (act.status === 'DONE') data.completedAt = null; // reopened
    if (dto.hoursLogged) data.loggedHours = { increment: dto.hoursLogged };

    const row = await this.prisma.$transaction(async (tx) => {
      await tx.activityUpdate.create({
        data: {
          activityId: id,
          authorId: actor.id,
          fromStatus: act.status,
          toStatus: to,
          note: dto.note ?? null,
          hoursLogged: dto.hoursLogged ?? null,
        },
      });
      await this.audit.log(
        {
          actor,
          entity: 'Activity',
          entityId: id,
          action: 'STATUS',
          projectId: act.projectId,
          summary: `${actor.name} moved "${act.title}" from ${STATUS_LABELS[act.status]} to ${STATUS_LABELS[to]}${dto.note ? `: ${dto.note}` : ''}`,
          diff: { status: [act.status, to] },
        },
        tx,
      );
      return tx.activity.update({ where: { id }, data, include: activityInclude });
    });

    // After commit: these never fail the request.
    await this.health.recalculateProject(act.projectId);
    const messages = [];
    const link = `/projects/${act.projectId}`;
    if (to === 'BLOCKED' && act.project.ownerId !== actor.id) {
      messages.push({
        userId: act.project.ownerId,
        type: 'BLOCKED' as const,
        title: `Blocked: ${act.title}`,
        body: dto.note,
        link,
        dedupeKey: `BLOCKED:${id}:${ymd(now)}`,
      });
    }
    if (to === 'DONE' && act.project.ownerId !== actor.id) {
      messages.push({
        userId: act.project.ownerId,
        type: 'STATUS_CHANGED' as const,
        title: `Done: ${act.title}`,
        body: `${actor.name} completed this in ${act.project.name}`,
        link,
      });
    }
    if (actor.id !== act.assigneeId) {
      messages.push({
        userId: act.assigneeId,
        type: 'STATUS_CHANGED' as const,
        title: `${act.title} is now ${to.replace('_', ' ').toLowerCase()}`,
        body: `Changed by ${actor.name}`,
        link,
      });
    }
    if (messages.length) await this.notifications.notify(messages);
    return toActivityDto(row, now);
  }

  async addComment(id: string, body: string, actor: UserDto): Promise<CommentDto> {
    const exists = await this.prisma.activity.findUnique({ where: { id }, select: { id: true, title: true, projectId: true } });
    if (!exists) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Activity not found' });
    const c = await this.prisma.comment.create({
      data: { activityId: id, authorId: actor.id, body },
      include: { author: { select: { name: true } } },
    });
    await this.audit.log({
      actor,
      entity: 'Comment',
      entityId: c.id,
      action: 'COMMENT',
      projectId: exists.projectId,
      summary: `${actor.name} commented on "${exists.title}"`,
      diff: { body: c.body.slice(0, 200) },
    });
    return { id: c.id, authorName: c.author.name, body: c.body, createdAt: c.createdAt.toISOString() };
  }
}
