import { Injectable } from '@nestjs/common';
import type { AuditEntryDto, AuditPageDto, ListAuditQuery } from '@tracker/shared';
import { toCsv } from '../common/csv.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

type Filters = Omit<ListAuditQuery, 'take' | 'skip'>;

/** Read side of the activity log (the write side is AuditService). */
@Injectable()
export class AuditQueryService {
  constructor(private readonly prisma: PrismaService) {}

  private where(f: Filters): Prisma.AuditLogWhereInput {
    return {
      ...(f.actorId ? { actorId: f.actorId } : {}),
      ...(f.entity ? { entity: f.entity } : {}),
      ...(f.action ? { action: f.action } : {}),
      ...(f.projectId ? { projectId: f.projectId } : {}),
      ...(f.from || f.to ? { createdAt: { ...(f.from ? { gte: f.from } : {}), ...(f.to ? { lte: f.to } : {}) } } : {}),
      ...(f.q ? { summary: { contains: f.q, mode: 'insensitive' as const } } : {}),
    };
  }

  private async projectNames(ids: (string | null)[]): Promise<Map<string, string>> {
    const unique = [...new Set(ids.filter((i): i is string => !!i))];
    if (unique.length === 0) return new Map();
    const rows = await this.prisma.project.findMany({ where: { id: { in: unique } }, select: { id: true, name: true } });
    return new Map(rows.map((r) => [r.id, r.name]));
  }

  async list(q: ListAuditQuery): Promise<AuditPageDto> {
    const where = this.where(q);
    const [rows, total] = await Promise.all([
      this.prisma.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, take: q.take, skip: q.skip }),
      this.prisma.auditLog.count({ where }),
    ]);
    const names = await this.projectNames(rows.map((r) => r.projectId));
    const items: AuditEntryDto[] = rows.map((r) => ({
      id: r.id,
      at: r.createdAt.toISOString(),
      actorId: r.actorId,
      actorName: r.actorName,
      actorEmail: r.actorEmail,
      entity: r.entity,
      entityId: r.entityId,
      action: r.action,
      summary: r.summary,
      projectId: r.projectId,
      projectName: r.projectId ? (names.get(r.projectId) ?? null) : null,
      diff: r.diff && typeof r.diff === 'object' && !Array.isArray(r.diff) ? (r.diff as Record<string, unknown>) : null,
      ip: r.ip,
    }));
    return { items, total };
  }

  /** Up to 10,000 of the newest matching rows, as a spreadsheet-safe CSV. */
  async exportCsv(f: Filters): Promise<string> {
    const rows = await this.prisma.auditLog.findMany({ where: this.where(f), orderBy: { createdAt: 'desc' }, take: 10_000 });
    const names = await this.projectNames(rows.map((r) => r.projectId));
    return toCsv(
      ['When (UTC)', 'User', 'Email', 'Action', 'Type', 'Record ID', 'Project', 'What happened', 'IP address'],
      rows.map((r) => [
        r.createdAt.toISOString(),
        r.actorName ?? '',
        r.actorEmail ?? '',
        r.action,
        r.entity,
        r.entityId,
        r.projectId ? (names.get(r.projectId) ?? '') : '',
        r.summary ?? '',
        r.ip ?? '',
      ]),
    );
  }
}
