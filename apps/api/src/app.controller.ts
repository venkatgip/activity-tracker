import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { Public } from './common/decorators.js';
import { PrismaService } from './prisma/prisma.service.js';

@Controller('health')
export class AppController {
  constructor(private readonly prisma: PrismaService) {}

  /** Liveness and database check for uptime monitors and Docker healthchecks. */
  @Public()
  @Get()
  async check() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { status: 'ok', db: 'up', time: new Date().toISOString() };
    } catch {
      throw new ServiceUnavailableException({ code: 'DB_DOWN', message: 'Database is not reachable' });
    }
  }
}
