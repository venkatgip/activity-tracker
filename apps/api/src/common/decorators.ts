import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { UserDto, UserRole } from '@tracker/shared';
import type { Request } from 'express';

export const IS_PUBLIC = 'isPublic';
export const ROLES = 'roles';

/** Route needs no session. */
export const Public = () => SetMetadata(IS_PUBLIC, true);
/** Route needs one of these roles (any signed-in user if omitted). */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES, roles);

export type AuthedRequest = Request & { user: UserDto };

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): UserDto => {
  return ctx.switchToHttp().getRequest<AuthedRequest>().user;
});
