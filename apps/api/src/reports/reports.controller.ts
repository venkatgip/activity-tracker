import { Controller, Get, Param, Query, Res } from '@nestjs/common';
import type { UserDto } from '@tracker/shared';
import type { Response } from 'express';
import { z } from 'zod';
import { AuditService } from '../common/audit.service.js';
import { CurrentUser } from '../common/decorators.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { ReportsService } from './reports.service.js';

const exportQuery = z.object({ projectId: z.string().optional(), assigneeId: z.string().optional() });

@Controller('reports')
export class ReportsController {
  constructor(
    private readonly reports: ReportsService,
    private readonly audit: AuditService,
  ) {}

  @Get('overview')
  overview() {
    return this.reports.overview();
  }

  @Get('person/:id')
  person(@Param('id') id: string) {
    return this.reports.person(id);
  }

  @Get('team/:id')
  team(@Param('id') id: string) {
    return this.reports.team(id);
  }

  @Get('project/:id')
  project(@Param('id') id: string) {
    return this.reports.project(id);
  }

  @Get('export.csv')
  async exportCsv(@Query(new ZodPipe(exportQuery)) q: z.output<typeof exportQuery>, @CurrentUser() user: UserDto, @Res() res: Response) {
    const csv = await this.reports.exportCsv(q);
    await this.audit.log({
      actor: user,
      entity: 'Report',
      entityId: 'activities.csv',
      action: 'EXPORT',
      projectId: q.projectId ?? null,
      summary: `${user.name} exported activities to CSV${q.projectId ? ' (one project)' : q.assigneeId ? ' (one person)' : ''}`,
    });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="activities.csv"');
    res.send(csv);
  }
}
