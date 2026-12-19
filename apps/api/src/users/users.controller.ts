import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { createUserSchema, updateUserSchema, type CreateUserInput, type UpdateUserInput, type UserDto } from '@tracker/shared';
import { CurrentUser, Roles } from '../common/decorators.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { UsersService } from './users.service.js';

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  list() {
    return this.users.list();
  }

  @Post()
  @Roles('ADMIN')
  create(@Body(new ZodPipe(createUserSchema)) dto: CreateUserInput, @CurrentUser() actor: UserDto) {
    return this.users.create(dto, actor);
  }

  @Patch(':id')
  @Roles('ADMIN')
  update(@Param('id') id: string, @Body(new ZodPipe(updateUserSchema)) dto: UpdateUserInput, @CurrentUser() actor: UserDto) {
    return this.users.update(id, dto, actor);
  }
}
