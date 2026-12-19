import { Body, Controller, ForbiddenException, Get, Inject, Post, Query, Req, Res, UnauthorizedException } from '@nestjs/common';
import { devLoginSchema, SESSION_COOKIE, type UserDto } from '@tracker/shared';
import type { Request, Response } from 'express';
import { AuditService } from '../common/audit.service.js';
import { CurrentUser, Public } from '../common/decorators.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { ENV, type Env } from '../config/env.js';
import { AccessService } from './access.service.js';
import { GoogleService } from './google.service.js';
import { SessionService } from './session.service.js';

const OAUTH_COOKIE = 'at_oauth';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly google: GoogleService,
    private readonly access: AccessService,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** Tells the login page which sign-in options to show. */
  @Public()
  @Get('options')
  options() {
    return { google: this.google.configured, devLogin: this.env.AUTH_DEV_LOGIN };
  }

  @Public()
  @Get('google')
  async startGoogle(@Res() res: Response) {
    const { url, state, verifier } = await this.google.begin();
    res.cookie(OAUTH_COOKIE, JSON.stringify({ state, verifier }), this.sessions.cookieOptions(10 * 60 * 1000));
    res.redirect(url);
  }

  @Public()
  @Get('google/callback')
  async googleCallback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const fail = (reason: string) => res.redirect(`${this.env.WEB_ORIGIN}/login?error=${reason}`);
    res.clearCookie(OAUTH_COOKIE, { path: '/' });
    if (error || !code || !state) return fail('cancelled');

    let saved: { state: string; verifier: string } | null = null;
    try {
      saved = JSON.parse(req.cookies?.[OAUTH_COOKIE] ?? 'null');
    } catch {
      saved = null;
    }
    if (!saved || saved.state !== state) return fail('state');

    try {
      const profile = await this.google.complete(code, saved.verifier);
      const user = await this.access.signInWithGoogle(profile);
      if (!user) {
        await this.audit.log({ actor: null, entity: 'Session', entityId: profile.email, action: 'LOGIN_DENIED', summary: `Sign-in refused for ${profile.email}` });
        return fail('not_allowed');
      }
      res.cookie(SESSION_COOKIE, await this.sessions.sign(user.id), this.sessions.cookieOptions());
      await this.audit.log({ actor: user, entity: 'Session', entityId: user.id, action: 'LOGIN', summary: `${user.name} signed in with Google` });
      return res.redirect(`${this.env.WEB_ORIGIN}/my-work`);
    } catch {
      return fail('failed');
    }
  }

  /** Development only. Disabled whenever NODE_ENV=production. */
  @Public()
  @Post('dev-login')
  async devLogin(@Body(new ZodPipe(devLoginSchema)) body: { email: string }, @Res({ passthrough: true }) res: Response) {
    if (!this.env.AUTH_DEV_LOGIN) throw new ForbiddenException({ code: 'DISABLED', message: 'Dev login is disabled' });
    const user = await this.access.devLogin(body.email);
    if (!user) throw new UnauthorizedException({ code: 'NOT_ALLOWED', message: 'This account is not active' });
    res.cookie(SESSION_COOKIE, await this.sessions.sign(user.id), this.sessions.cookieOptions());
    await this.audit.log({ actor: user, entity: 'Session', entityId: user.id, action: 'LOGIN', summary: `${user.name} signed in (development login)` });
    return user;
  }

  @Get('me')
  me(@CurrentUser() user: UserDto) {
    return user;
  }

  @Post('logout')
  async logout(@CurrentUser() user: UserDto, @Res({ passthrough: true }) res: Response) {
    res.clearCookie(SESSION_COOKIE, { path: '/' });
    await this.audit.log({ actor: user, entity: 'Session', entityId: user.id, action: 'LOGOUT', summary: `${user.name} signed out` });
    return { ok: true };
  }
}
