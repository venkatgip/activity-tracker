import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { CreateProjectInput, ProjectDto, ProjectStatus, UpdateProjectInput, UserDto } from '@tracker/shared';
import { AuditService } from '../common/audit.service.js';
import { diffFields } from '../common/diff.js';
import { projectInclude, toProjectDto } from '../common/mappers.js';
import { HealthService } from '../health/health.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface ProjectFilters {
  status?: ProjectStatus;
  teamId?: string;
  includeArchived?: boolean;
}

@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly health: HealthService,
    private readonly audit: AuditService,
  ) {}

  async list(f: ProjectFilters): Promise<ProjectDto[]> {
    const rows = await this.prisma.project.findMany({
      where: {
        ...(f.status ? { status: f.status } : {}),
        ...(f.teamId ? { teamId: f.teamId } : {}),
        ...(f.includeArchived ? {} : { archivedAt: null }),
      },
      include: projectInclude,
      orderBy: { name: 'asc' },
    });
    const counts = await this.health.countsFor(rows.map((r) => r.id));
    return rows.map((r) => toProjectDto(r, counts.get(r.id)));
  }

  async get(id: string, withCounts = false): Promise<ProjectDto> {
    const row = await this.prisma.project.findUnique({ where: { id }, include: projectInclude });
    if (!row) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Project not found' });
    const counts = withCounts ? (await this.health.countsFor([id])).get(id) : undefined;
    return toProjectDto(row, counts);
  }

  private async assertRefs(teamId?: string, ownerId?: string) {
    if (teamId && !(await this.prisma.team.findUnique({ where: { id: teamId }, select: { id: true } }))) {
      throw new BadRequestException({ code: 'UNKNOWN_TEAM', message: 'Team does not exist' });
    }
    if (ownerId && !(await this.prisma.user.findFirst({ where: { id: ownerId, isActive: true }, select: { id: true } }))) {
      throw new BadRequestException({ code: 'UNKNOWN_USER', message: 'Owner does not exist or is inactive' });
    }
  }

  async create(dto: CreateProjectInput, actor: UserDto): Promise<ProjectDto> {
    await this.assertRefs(dto.teamId, dto.ownerId);
    const row = await this.prisma.project.create({ data: dto, include: projectInclude });
    await this.audit.log({
      actor,
      entity: 'Project',
      entityId: row.id,
      action: 'CREATE',
      projectId: row.id,
      summary: `${actor.name} created project ${row.name} for team ${row.team.name}`,
    });
    await this.health.recalculateProject(row.id);
    return this.get(row.id, true);
  }

  async update(id: string, dto: UpdateProjectInput, actor: UserDto): Promise<ProjectDto> {
    const before = await this.get(id);
    await this.assertRefs(dto.teamId, dto.ownerId);
    await this.prisma.project.update({ where: { id }, data: dto });
    const diff = diffFields(before as unknown as Record<string, unknown>, dto);
    await this.audit.log({
      actor,
      entity: 'Project',
      entityId: id,
      action: diff.status ? 'STATUS' : 'UPDATE',
      projectId: id,
      summary: diff.status
        ? `${actor.name} changed project ${before.name} from ${String(diff.status[0]).toLowerCase()} to ${String(diff.status[1]).toLowerCase()}`
        : `${actor.name} updated project ${before.name} (${Object.keys(diff).join(', ') || 'no changes'})`,
      diff,
    });
    await this.health.recalculateProject(id);
    return this.get(id, true);
  }

  async archive(id: string, actor: UserDto) {
    const project = await this.get(id);
    await this.prisma.project.update({ where: { id }, data: { archivedAt: new Date() } });
    await this.audit.log({ actor, entity: 'Project', entityId: id, action: 'ARCHIVE', projectId: id, summary: `${actor.name} archived project ${project.name}` });
    return { ok: true };
  }
}
