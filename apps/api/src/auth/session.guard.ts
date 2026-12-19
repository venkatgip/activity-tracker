import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { CSRF_HEADER, CSRF_VALUE, SESSION_COOKIE, type UserDto } from '@tracker/shared';
import type { Request } from 'express';
import { IS_PUBLIC, type AuthedRequest } from '../common/decorators.js';
import { userSelect } from '../common/select.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SessionService } from './session.service.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const CACHE_MS = 10_000;

/** Global guard: verifies the session cookie, loads the user, and applies CSRF protection. */
@Injectable()
export class SessionGuard implements CanActivate {
  private readonly cache = new Map<string, { user: UserDto; at: number }>();

  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<Request>();

    // CSRF: SameSite=Lax cookies plus a custom header that cross-site forms cannot send.
    if (!SAFE_METHODS.has(req.method) && req.headers[CSRF_HEADER] !== CSRF_VALUE) {
      throw new ForbiddenException({ code: 'CSRF', message: 'Missing request header' });
    }

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (isPublic) return true;

    const userId = await this.sessions.verify(req.cookies?.[SESSION_COOKIE]);
    if (!userId) throw new UnauthorizedException({ code: 'UNAUTHENTICATED', message: 'Please sign in' });

    const user = await this.loadUser(userId);
    if (!user || !user.isActive) {
      throw new UnauthorizedException({ code: 'UNAUTHENTICATED', message: 'Account is not active' });
    }
    (req as AuthedRequest).user = user;
    return true;
  }

  private async loadUser(id: string): Promise<UserDto | null> {
    const hit = this.cache.get(id);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.user;
    const user = await this.prisma.user.findUnique({ where: { id }, select: userSelect });
    if (user) this.cache.set(id, { user, at: Date.now() });
    else this.cache.delete(id);
    return user;
  }
}
