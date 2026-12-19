import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import {
  createProjectSchema,
  PROJECT_STATUSES,
  updateProjectSchema,
  type CreateProjectInput,
  type UpdateProjectInput,
  type UserDto,
} from '@tracker/shared';
import { z } from 'zod';
import { CurrentUser, Roles } from '../common/decorators.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { ProjectsService } from './projects.service.js';

const listQuery = z.object({
  status: z.enum(PROJECT_STATUSES).optional(),
  teamId: z.string().optional(),
  includeArchived: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});

@Controller('projects')
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Get()
  list(@Query(new ZodPipe(listQuery)) q: z.output<typeof listQuery>) {
    return this.projects.list(q);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.projects.get(id);
  }

  /** Progress, health and activity counts. */
  @Get(':id/summary')
  summary(@Param('id') id: string) {
    return this.projects.get(id, true);
  }

  @Post()
  @Roles('ADMIN', 'MANAGER')
  create(@Body(new ZodPipe(createProjectSchema)) dto: CreateProjectInput, @CurrentUser() actor: UserDto) {
    return this.projects.create(dto, actor);
  }

  @Patch(':id')
  @Roles('ADMIN', 'MANAGER')
  update(@Param('id') id: string, @Body(new ZodPipe(updateProjectSchema)) dto: UpdateProjectInput, @CurrentUser() actor: UserDto) {
    return this.projects.update(id, dto, actor);
  }

  @Delete(':id')
  @Roles('ADMIN', 'MANAGER')
  archive(@Param('id') id: string, @CurrentUser() actor: UserDto) {
    return this.projects.archive(id, actor);
  }
}
