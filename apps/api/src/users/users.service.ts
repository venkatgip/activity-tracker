import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { CreateUserInput, UpdateUserInput, UserDto } from '@tracker/shared';
import { nameFromEmail } from '../auth/access.service.js';
import { AuditService } from '../common/audit.service.js';
import { diffFields } from '../common/diff.js';
import { userSelect } from '../common/select.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  list(): Promise<UserDto[]> {
    return this.prisma.user.findMany({ select: userSelect, orderBy: [{ isActive: 'desc' }, { name: 'asc' }] });
  }

  /** Admin adds someone by email before their first Google sign-in (googleId is linked on first login). */
  async create(dto: CreateUserInput, actor: UserDto): Promise<UserDto> {
    const user = await this.prisma.user.create({
      data: { email: dto.email, name: dto.name || nameFromEmail(dto.email), role: dto.role },
      select: userSelect,
    });
    await this.audit.log({
      actor,
      entity: 'User',
      entityId: user.id,
      action: 'CREATE',
      summary: `${actor.name} added ${user.name} (${user.email}) as ${user.role.toLowerCase()}`,
    });
    return user;
  }

  async update(id: string, dto: UpdateUserInput, actor: UserDto): Promise<UserDto> {
    if (id === actor.id && ((dto.role && dto.role !== 'ADMIN') || dto.isActive === false)) {
      throw new BadRequestException({ code: 'SELF_CHANGE', message: 'You cannot demote or deactivate yourself' });
    }
    const before = await this.prisma.user.findUnique({ where: { id }, select: userSelect });
    if (!before) throw new NotFoundException({ code: 'NOT_FOUND', message: 'User not found' });
    const user = await this.prisma.user.update({ where: { id }, data: dto, select: userSelect });
    const diff = diffFields(before, dto);
    const what = diff.role
      ? `changed the role of ${user.name} from ${before.role.toLowerCase()} to ${user.role.toLowerCase()}`
      : diff.isActive
        ? `${user.isActive ? 'reactivated' : 'deactivated'} ${user.name}`
        : `updated ${user.name} (${Object.keys(diff).join(', ') || 'no changes'})`;
    await this.audit.log({
      actor,
      entity: 'User',
      entityId: id,
      action: diff.role ? 'ROLE_CHANGE' : diff.isActive ? 'ACTIVE_CHANGE' : 'UPDATE',
      summary: `${actor.name} ${what}`,
      diff,
    });
    return user;
  }
}
