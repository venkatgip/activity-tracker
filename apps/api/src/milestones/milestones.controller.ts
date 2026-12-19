import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { createMilestoneSchema, updateMilestoneSchema, type UserDto } from '@tracker/shared';
import type { z } from 'zod';
import { CurrentUser, Roles } from '../common/decorators.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { MilestonesService } from './milestones.service.js';

@Controller()
export class MilestonesController {
  constructor(private readonly milestones: MilestonesService) {}

  @Get('projects/:projectId/milestones')
  list(@Param('projectId') projectId: string) {
    return this.milestones.list(projectId);
  }

  @Post('projects/:projectId/milestones')
  @Roles('ADMIN', 'MANAGER')
  create(@Param('projectId') projectId: string, @Body(new ZodPipe(createMilestoneSchema)) dto: z.infer<typeof createMilestoneSchema>, @CurrentUser() actor: UserDto) {
    return this.milestones.create(projectId, dto, actor);
  }

  @Patch('milestones/:id')
  @Roles('ADMIN', 'MANAGER')
  update(@Param('id') id: string, @Body(new ZodPipe(updateMilestoneSchema)) dto: z.infer<typeof updateMilestoneSchema>, @CurrentUser() actor: UserDto) {
    return this.milestones.update(id, dto, actor);
  }

  @Delete('milestones/:id')
  @Roles('ADMIN', 'MANAGER')
  remove(@Param('id') id: string, @CurrentUser() actor: UserDto) {
    return this.milestones.remove(id, actor);
  }
}
