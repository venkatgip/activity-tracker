import { Body, Controller, Delete, Get, Param, Patch, Post, Put } from '@nestjs/common';
import { createTeamSchema, setTeamMembersSchema, updateTeamSchema, type UserDto } from '@tracker/shared';
import type { z } from 'zod';
import { CurrentUser, Roles } from '../common/decorators.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { TeamsService } from './teams.service.js';

@Controller('teams')
export class TeamsController {
  constructor(private readonly teams: TeamsService) {}

  @Get()
  list() {
    return this.teams.list();
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.teams.get(id);
  }

  @Post()
  @Roles('ADMIN', 'MANAGER')
  create(@Body(new ZodPipe(createTeamSchema)) dto: z.infer<typeof createTeamSchema>, @CurrentUser() actor: UserDto) {
    return this.teams.create(dto, actor);
  }

  @Patch(':id')
  @Roles('ADMIN', 'MANAGER')
  update(@Param('id') id: string, @Body(new ZodPipe(updateTeamSchema)) dto: z.infer<typeof updateTeamSchema>, @CurrentUser() actor: UserDto) {
    return this.teams.update(id, dto, actor);
  }

  @Put(':id/members')
  @Roles('ADMIN', 'MANAGER')
  setMembers(@Param('id') id: string, @Body(new ZodPipe(setTeamMembersSchema)) dto: z.infer<typeof setTeamMembersSchema>, @CurrentUser() actor: UserDto) {
    return this.teams.setMembers(id, dto, actor);
  }

  @Delete(':id')
  @Roles('ADMIN')
  remove(@Param('id') id: string, @CurrentUser() actor: UserDto) {
    return this.teams.remove(id, actor);
  }
}
