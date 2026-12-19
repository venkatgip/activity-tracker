import { Injectable, NotFoundException } from '@nestjs/common';
import type { MilestoneDto, UserDto } from '@tracker/shared';
import type { z } from 'zod';
import type { createMilestoneSchema, updateMilestoneSchema } from '@tracker/shared';
import { AuditService } from '../common/audit.service.js';
import { diffFields } from '../common/diff.js';
import { PrismaService } from '../prisma/prisma.service.js';

const toDto = (m: { id: string; projectId: string; name: string; dueDate: Date; doneAt: Date | null }): MilestoneDto => ({
  id: m.id,
  projectId: m.projectId,
  name: m.name,
  dueDate: m.dueDate.toISOString(),
  doneAt: m.doneAt?.toISOString() ?? null,
});

@Injectable()
export class MilestonesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(projectId: string): Promise<MilestoneDto[]> {
    const rows = await this.prisma.milestone.findMany({ where: { projectId }, orderBy: { dueDate: 'asc' } });
    return rows.map(toDto);
  }

  async create(projectId: string, dto: z.infer<typeof createMilestoneSchema>, actor: UserDto) {
    const project = await this.prisma.project.findUnique({ where: { id: projectId }, select: { id: true, name: true } });
    if (!project) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Project not found' });
    const row = await this.prisma.milestone.create({ data: { projectId, ...dto } });
    await this.audit.log({
      actor,
      entity: 'Milestone',
      entityId: row.id,
      action: 'CREATE',
      projectId,
      summary: `${actor.name} added milestone "${row.name}" to ${project.name}, due ${row.dueDate.toISOString().slice(0, 10)}`,
    });
    return toDto(row);
  }

  async update(id: string, dto: z.infer<typeof updateMilestoneSchema>, actor: UserDto) {
    const existing = await this.prisma.milestone.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Milestone not found' });
    const row = await this.prisma.milestone.update({
      where: { id },
      data: {
        name: dto.name,
        dueDate: dto.dueDate,
        ...(dto.done === undefined ? {} : { doneAt: dto.done ? (existing.doneAt ?? new Date()) : null }),
      },
    });
    const diff = diffFields(existing, { name: dto.name, dueDate: dto.dueDate });
    await this.audit.log({
      actor,
      entity: 'Milestone',
      entityId: id,
      action: dto.done === undefined ? 'UPDATE' : 'DONE_CHANGE',
      projectId: existing.projectId,
      summary:
        dto.done === undefined
          ? `${actor.name} updated milestone "${row.name}" (${Object.keys(diff).join(', ') || 'no changes'})`
          : `${actor.name} marked milestone "${row.name}" ${dto.done ? 'done' : 'not done'}`,
      diff,
    });
    return toDto(row);
  }

  async remove(id: string, actor: UserDto) {
    const existing = await this.prisma.milestone.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Milestone not found' });
    await this.prisma.milestone.delete({ where: { id } });
    await this.audit.log({
      actor,
      entity: 'Milestone',
      entityId: id,
      action: 'DELETE',
      projectId: existing.projectId,
      summary: `${actor.name} deleted milestone "${existing.name}"`,
    });
    return { ok: true };
  }
}
