import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { TeamDto, UserDto } from '@tracker/shared';
import { z } from 'zod';
import type { createTeamSchema, setTeamMembersSchema, updateTeamSchema } from '@tracker/shared';
import { AuditService } from '../common/audit.service.js';
import { diffFields } from '../common/diff.js';
import { teamInclude, toTeamDto } from '../common/mappers.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class TeamsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<TeamDto[]> {
    const rows = await this.prisma.team.findMany({ include: teamInclude, orderBy: { name: 'asc' } });
    return rows.map(toTeamDto);
  }

  async get(id: string): Promise<TeamDto> {
    const row = await this.prisma.team.findUnique({ where: { id }, include: teamInclude });
    if (!row) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Team not found' });
    return toTeamDto(row);
  }

  async create(dto: z.infer<typeof createTeamSchema>, actor: UserDto): Promise<TeamDto> {
    const row = await this.prisma.team.create({ data: dto, include: teamInclude });
    await this.audit.log({ actor, entity: 'Team', entityId: row.id, action: 'CREATE', summary: `${actor.name} created team ${row.name}` });
    return toTeamDto(row);
  }

  async update(id: string, dto: z.infer<typeof updateTeamSchema>, actor: UserDto): Promise<TeamDto> {
    const before = await this.get(id);
    const row = await this.prisma.team.update({ where: { id }, data: dto, include: teamInclude });
    const diff = diffFields({ name: before.name, description: before.description }, dto);
    await this.audit.log({
      actor,
      entity: 'Team',
      entityId: id,
      action: 'UPDATE',
      summary: `${actor.name} updated team ${row.name} (${Object.keys(diff).join(', ') || 'no changes'})`,
      diff,
    });
    return toTeamDto(row);
  }

  /** Replaces the whole member list in one transaction. */
  async setMembers(id: string, dto: z.infer<typeof setTeamMembersSchema>, actor: UserDto): Promise<TeamDto> {
    const team = await this.get(id);
    const userIds = [...new Set(dto.members.map((m) => m.userId))];
    const found = await this.prisma.user.count({ where: { id: { in: userIds }, isActive: true } });
    if (found !== userIds.length) {
      throw new BadRequestException({ code: 'UNKNOWN_USER', message: 'One or more users do not exist or are inactive' });
    }
    await this.prisma.$transaction([
      this.prisma.teamMember.deleteMany({ where: { teamId: id } }),
      this.prisma.teamMember.createMany({
        data: dto.members.map((m) => ({ teamId: id, userId: m.userId, role: m.role })),
        skipDuplicates: true,
      }),
    ]);
    await this.audit.log({
      actor,
      entity: 'Team',
      entityId: id,
      action: 'MEMBERS_SET',
      summary: `${actor.name} set the members of team ${team.name} to ${userIds.length} people`,
      diff: { members: [team.members.length, userIds.length] },
    });
    return this.get(id);
  }

  async remove(id: string, actor: UserDto) {
    const team = await this.get(id);
    if (team.projectCount > 0) {
      throw new ConflictException({ code: 'TEAM_HAS_PROJECTS', message: 'Move or archive the team\'s projects first' });
    }
    await this.prisma.team.delete({ where: { id } });
    await this.audit.log({ actor, entity: 'Team', entityId: id, action: 'DELETE', summary: `${actor.name} deleted team ${team.name}` });
    return { ok: true };
  }
}
