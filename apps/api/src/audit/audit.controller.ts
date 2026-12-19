import { Controller, Get, Query, Res } from '@nestjs/common';
import { listAuditQuerySchema, type ListAuditQuery, type UserDto } from '@tracker/shared';
import type { Response } from 'express';
import { AuditService } from '../common/audit.service.js';
import { CurrentUser, Roles } from '../common/decorators.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { AuditQueryService } from './audit-query.service.js';

/** The activity log is for administrators only. */
@Controller('audit')
@Roles('ADMIN')
export class AuditController {
  constructor(
    private readonly query: AuditQueryService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  list(@Query(new ZodPipe(listAuditQuerySchema)) q: ListAuditQuery) {
    return this.query.list(q);
  }

  @Get('export.csv')
  async exportCsv(@Query(new ZodPipe(listAuditQuerySchema)) q: ListAuditQuery, @CurrentUser() user: UserDto, @Res() res: Response) {
    const { take: _take, skip: _skip, ...filters } = q;
    const csv = await this.query.exportCsv(filters);
    await this.audit.log({ actor: user, entity: 'Report', entityId: 'activity-log.csv', action: 'EXPORT', summary: `${user.name} exported the activity log to CSV` });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="activity-log.csv"');
    res.send(csv);
  }
}
