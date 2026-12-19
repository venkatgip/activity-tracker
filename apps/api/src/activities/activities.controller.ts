import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import {
  createActivitySchema,
  createCommentSchema,
  listActivitiesQuerySchema,
  updateActivitySchema,
  updateStatusSchema,
  type CreateActivityInput,
  type ListActivitiesQuery,
  type UpdateActivityInput,
  type UpdateStatusInput,
  type UserDto,
} from '@tracker/shared';
import type { z } from 'zod';
import { CurrentUser, Roles } from '../common/decorators.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { ActivitiesService } from './activities.service.js';

@Controller('activities')
export class ActivitiesController {
  constructor(private readonly activities: ActivitiesService) {}

  @Get()
  list(@Query(new ZodPipe(listActivitiesQuerySchema)) q: ListActivitiesQuery) {
    return this.activities.list(q);
  }

  /** My open work. Declared before ':id' so "my" is not treated as an id. */
  @Get('my')
  my(@CurrentUser() user: UserDto) {
    return this.activities.list({ assigneeId: user.id, open: true, take: 500, skip: 0 });
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.activities.get(id);
  }

  @Get(':id/history')
  history(@Param('id') id: string) {
    return this.activities.history(id);
  }

  @Post()
  @Roles('ADMIN', 'MANAGER', 'MEMBER')
  create(@Body(new ZodPipe(createActivitySchema)) dto: CreateActivityInput, @CurrentUser() actor: UserDto) {
    return this.activities.create(dto, actor);
  }

  @Patch(':id')
  @Roles('ADMIN', 'MANAGER', 'MEMBER')
  update(@Param('id') id: string, @Body(new ZodPipe(updateActivitySchema)) dto: UpdateActivityInput, @CurrentUser() actor: UserDto) {
    return this.activities.update(id, dto, actor);
  }

  @Post(':id/updates')
  @Roles('ADMIN', 'MANAGER', 'MEMBER')
  updateStatus(@Param('id') id: string, @Body(new ZodPipe(updateStatusSchema)) dto: UpdateStatusInput, @CurrentUser() actor: UserDto) {
    return this.activities.applyStatus(id, dto, actor);
  }

  @Post(':id/comments')
  @Roles('ADMIN', 'MANAGER', 'MEMBER')
  comment(@Param('id') id: string, @Body(new ZodPipe(createCommentSchema)) dto: z.infer<typeof createCommentSchema>, @CurrentUser() actor: UserDto) {
    return this.activities.addComment(id, dto.body, actor);
  }
}
