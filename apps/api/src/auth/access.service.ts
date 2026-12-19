import { Inject, Injectable } from '@nestjs/common';
import type { UserDto } from '@tracker/shared';
import { userSelect } from '../common/select.js';
import { ENV, type Env } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { GoogleProfile } from './google.service.js';

export const nameFromEmail = (email: string) =>
  email
    .split('@')[0]
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

/** Decides who may sign in, and creates or links the user record. */
@Injectable()
export class AccessService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /**
   * Access rules:
   *  1. A user an admin created in advance (by email) may sign in.
   *  2. Anyone in ADMIN_EMAILS may sign in and becomes ADMIN.
   *  3. Anyone from ALLOWED_DOMAIN (verified Google Workspace account) may sign in as MEMBER.
   * Deactivated users are always refused.
   */
  async signInWithGoogle(profile: GoogleProfile): Promise<UserDto | null> {
    if (!profile.emailVerified) return null;
    const email = profile.email;
    const isBootstrapAdmin = this.env.ADMIN_EMAILS.includes(email);
    const domain = this.env.ALLOWED_DOMAIN;
    const domainOk = !!domain && email.endsWith(`@${domain}`) && profile.hd === domain;

    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (!existing) {
      if (!isBootstrapAdmin && !domainOk) return null;
      return this.prisma.user.create({
        data: {
          email,
          googleId: profile.sub,
          name: profile.name,
          avatarUrl: profile.picture,
          role: isBootstrapAdmin ? 'ADMIN' : 'MEMBER',
        },
        select: userSelect,
      });
    }
    if (!existing.isActive) return null;
    if (existing.googleId && existing.googleId !== profile.sub) return null; // different Google account

    return this.prisma.user.update({
      where: { id: existing.id },
      data: {
        googleId: profile.sub,
        avatarUrl: profile.picture ?? existing.avatarUrl,
        ...(isBootstrapAdmin && existing.role !== 'ADMIN' ? { role: 'ADMIN' } : {}),
      },
      select: userSelect,
    });
  }

  /** Development only (AUTH_DEV_LOGIN=true): sign in by email without Google. */
  async devLogin(rawEmail: string): Promise<UserDto | null> {
    const email = rawEmail.toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      if (!existing.isActive) return null;
      // Same rule as Google sign-in: anyone listed in ADMIN_EMAILS is an admin.
      if (this.env.ADMIN_EMAILS.includes(email) && existing.role !== 'ADMIN') {
        return this.prisma.user.update({ where: { id: existing.id }, data: { role: 'ADMIN' }, select: userSelect });
      }
      return this.prisma.user.findUnique({ where: { id: existing.id }, select: userSelect });
    }
    return this.prisma.user.create({
      data: {
        email,
        name: nameFromEmail(email),
        role: this.env.ADMIN_EMAILS.includes(email) ? 'ADMIN' : 'MEMBER',
      },
      select: userSelect,
    });
  }
}
