import { Injectable, Logger } from '@nestjs/common';
import type { ProjectCounts } from '@tracker/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { computeCounts, computeHealth, type ActivityFacts } from './health.rules.js';

export const toFacts = (a: {
  status: ActivityFacts['status'];
  dueDate: Date | null;
  estimatedHours: { toNumber(): number } | null;
  lastUpdateAt: Date;
}): ActivityFacts => ({
  status: a.status,
  dueDate: a.dueDate,
  estimatedHours: a.estimatedHours ? a.estimatedHours.toNumber() : null,
  lastUpdateAt: a.lastUpdateAt,
});

const factsSelect = { status: true, dueDate: true, estimatedHours: true, lastUpdateAt: true } as const;

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);
  constructor(private readonly prisma: PrismaService) {}

  /** Recalculates the cached health columns of one project. Never throws into the caller. */
  async recalculateProject(projectId: string, now = new Date()): Promise<void> {
    try {
      const project = await this.prisma.project.findUnique({
        where: { id: projectId },
        select: { id: true, status: true, targetDate: true },
      });
      if (!project) return;
      const rows = await this.prisma.activity.findMany({ where: { projectId }, select: factsSelect });
      const result = computeHealth(project, rows.map(toFacts), now);
      await this.prisma.project.update({
        where: { id: projectId },
        data: { health: result.health, healthReason: result.reason, progressPct: result.progressPct, healthAt: now },
      });
    } catch (err) {
      this.logger.error(`Health recalculation failed for ${projectId}: ${(err as Error).message}`);
    }
  }

  async recalculateAll(now = new Date()): Promise<number> {
    const projects = await this.prisma.project.findMany({ where: { archivedAt: null }, select: { id: true } });
    for (const p of projects) await this.recalculateProject(p.id, now);
    return projects.length;
  }

  /** Activity counts per project, computed with the same rules as the health engine. */
  async countsFor(projectIds: string[], now = new Date()): Promise<Map<string, ProjectCounts>> {
    const out = new Map<string, ProjectCounts>();
    if (projectIds.length === 0) return out;
    const rows = await this.prisma.activity.findMany({
      where: { projectId: { in: projectIds } },
      select: { projectId: true, ...factsSelect },
    });
    const grouped = new Map<string, ActivityFacts[]>();
    for (const r of rows) {
      const list = grouped.get(r.projectId) ?? [];
      list.push(toFacts(r));
      grouped.set(r.projectId, list);
    }
    for (const id of projectIds) out.set(id, computeCounts(grouped.get(id) ?? [], now));
    return out;
  }
}
