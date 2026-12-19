import { Injectable, NotFoundException } from '@nestjs/common';
import {
  ACTIVITY_STATUSES,
  HEALTHS,
  type ActivityDto,
  type ActivityStatus,
  type Health,
  type OverviewDto,
  type PersonReportDto,
  type ProjectReportDto,
  type TeamReportDto,
  type WorkloadRow,
} from '@tracker/shared';
import { toCsv } from '../common/csv.js';
import { activityInclude, projectInclude, toActivityDto, toProjectDto } from '../common/mappers.js';
import { HealthService } from '../health/health.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const zeroStatuses = () => Object.fromEntries(ACTIVITY_STATUSES.map((s) => [s, 0])) as Record<ActivityStatus, number>;
const needsAttention = (a: ActivityDto) => a.status === 'BLOCKED' || a.isOverdue || a.isStale;

function mondayOf(d: Date): string {
  const day = (d.getUTCDay() + 6) % 7; // Monday = 0
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day)).toISOString().slice(0, 10);
}

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly health: HealthService,
  ) {}

  /** Dashboard: every active project by health, plus work that needs attention. */
  async overview(): Promise<OverviewDto> {
    const now = new Date();
    const rows = await this.prisma.project.findMany({
      where: { archivedAt: null, status: { in: ['PLANNING', 'ACTIVE', 'ON_HOLD'] } },
      include: projectInclude,
    });
    const counts = await this.health.countsFor(rows.map((r) => r.id), now);
    const order: Record<Health, number> = { RED: 0, AMBER: 1, GREEN: 2, GREY: 3 };
    const projects = rows
      .map((r) => toProjectDto(r, counts.get(r.id)))
      .sort((a, b) => order[a.health] - order[b.health] || a.name.localeCompare(b.name));
    const projectsByHealth = Object.fromEntries(HEALTHS.map((h) => [h, 0])) as Record<Health, number>;
    for (const p of projects) projectsByHealth[p.health]++;

    const open = await this.prisma.activity.findMany({
      where: { status: { notIn: ['DONE', 'CANCELLED'] }, project: { archivedAt: null } },
      include: activityInclude,
    });
    const attention = open.map((r) => toActivityDto(r, now)).filter(needsAttention).slice(0, 30);
    return { projectsByHealth, projects, attention };
  }

  async person(userId: string): Promise<PersonReportDto> {
    const now = new Date();
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true, email: true, role: true } });
    if (!user) throw new NotFoundException({ code: 'NOT_FOUND', message: 'User not found' });
    const rows = await this.prisma.activity.findMany({ where: { assigneeId: userId }, include: activityInclude });
    const dtos = rows.map((r) => toActivityDto(r, now));

    const byStatus = zeroStatuses();
    for (const a of dtos) byStatus[a.status]++;
    const since = now.getTime() - 56 * DAY_MS;
    const weeks = new Map<string, number>();
    for (let i = 7; i >= 0; i--) weeks.set(mondayOf(new Date(now.getTime() - i * 7 * DAY_MS)), 0);
    let completedLast30Days = 0;
    for (const a of dtos) {
      if (a.status !== 'DONE' || !a.completedAt) continue;
      const t = new Date(a.completedAt).getTime();
      if (t >= now.getTime() - 30 * DAY_MS) completedLast30Days++;
      if (t >= since) {
        const key = mondayOf(new Date(t));
        if (weeks.has(key)) weeks.set(key, (weeks.get(key) ?? 0) + 1);
      }
    }
    return {
      user,
      byStatus,
      overdue: dtos.filter((a) => a.isOverdue).length,
      stale: dtos.filter((a) => a.isStale).length,
      completedLast30Days,
      completedByWeek: [...weeks.entries()].map(([weekStart, count]) => ({ weekStart, count })),
      open: dtos.filter((a) => a.status !== 'DONE' && a.status !== 'CANCELLED'),
    };
  }

  async team(teamId: string): Promise<TeamReportDto> {
    const now = new Date();
    const team = await this.prisma.team.findUnique({
      where: { id: teamId },
      include: { members: { include: { user: { select: { id: true, name: true } } } } },
    });
    if (!team) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Team not found' });
    const rows = await this.prisma.activity.findMany({
      where: { project: { teamId, archivedAt: null } },
      include: activityInclude,
    });
    const dtos = rows.map((r) => toActivityDto(r, now));

    const workload: WorkloadRow[] = team.members.map((m) => {
      const mine = dtos.filter((a) => a.assigneeId === m.userId);
      const open = mine.filter((a) => a.status !== 'DONE' && a.status !== 'CANCELLED');
      return {
        userId: m.userId,
        name: m.user.name,
        open: open.length,
        blocked: open.filter((a) => a.status === 'BLOCKED').length,
        overdue: open.filter((a) => a.isOverdue).length,
        done: mine.filter((a) => a.status === 'DONE').length,
      };
    });
    workload.sort((a, b) => b.open - a.open || a.name.localeCompare(b.name));
    return {
      team: { id: team.id, name: team.name },
      workload,
      blocked: dtos.filter((a) => a.status === 'BLOCKED'),
    };
  }

  async project(projectId: string): Promise<ProjectReportDto> {
    const now = new Date();
    const row = await this.prisma.project.findUnique({ where: { id: projectId }, include: projectInclude });
    if (!row) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Project not found' });
    const [acts, milestones, counts] = await Promise.all([
      this.prisma.activity.findMany({ where: { projectId }, include: activityInclude }),
      this.prisma.milestone.findMany({ where: { projectId }, orderBy: { dueDate: 'asc' } }),
      this.health.countsFor([projectId], now),
    ]);
    const dtos = acts.map((r) => toActivityDto(r, now));
    const byStatus = zeroStatuses();
    for (const a of dtos) byStatus[a.status]++;
    return {
      project: toProjectDto(row, counts.get(projectId)),
      byStatus,
      milestones: milestones.map((m) => ({
        id: m.id,
        projectId: m.projectId,
        name: m.name,
        dueDate: m.dueDate.toISOString(),
        doneAt: m.doneAt?.toISOString() ?? null,
      })),
      attention: dtos.filter(needsAttention),
    };
  }

  async exportCsv(filter: { projectId?: string; assigneeId?: string }): Promise<string> {
    const rows = await this.prisma.activity.findMany({
      where: { ...(filter.projectId ? { projectId: filter.projectId } : {}), ...(filter.assigneeId ? { assigneeId: filter.assigneeId } : {}) },
      include: activityInclude,
      orderBy: [{ projectId: 'asc' }, { createdAt: 'asc' }],
    });
    return toCsv(
      ['Project', 'Activity', 'Assignee', 'Status', 'Priority', 'Due date', 'Estimated hours', 'Logged hours', 'Blocked reason', 'Last update'],
      rows.map((a) => [
        a.project.name,
        a.title,
        a.assignee.name,
        a.status,
        a.priority,
        a.dueDate?.toISOString().slice(0, 10) ?? '',
        a.estimatedHours?.toNumber() ?? '',
        a.loggedHours.toNumber(),
        a.blockedReason ?? '',
        a.lastUpdateAt.toISOString(),
      ]),
    );
  }
}
