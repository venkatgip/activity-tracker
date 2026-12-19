import { Inject, Injectable } from '@nestjs/common';
import type { CookieOptions } from 'express';
import { jwtVerify, SignJWT } from 'jose';
import { ENV, type Env } from '../config/env.js';

const SESSION_DAYS = 7;

@Injectable()
export class SessionService {
  private readonly key: Uint8Array;

  constructor(@Inject(ENV) private readonly env: Env) {
    this.key = new TextEncoder().encode(env.SESSION_SECRET);
  }

  sign(userId: string): Promise<string> {
    return new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(userId)
      .setIssuedAt()
      .setExpirationTime(`${SESSION_DAYS}d`)
      .sign(this.key);
  }

  /** Returns the user id, or null if the token is missing, forged or expired. */
  async verify(token: string | undefined): Promise<string | null> {
    if (!token) return null;
    try {
      const { payload } = await jwtVerify(token, this.key, { algorithms: ['HS256'] });
      return payload.sub ?? null;
    } catch {
      return null;
    }
  }

  cookieOptions(maxAgeMs = SESSION_DAYS * 24 * 60 * 60 * 1000): CookieOptions {
    return {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.env.NODE_ENV === 'production',
      path: '/',
      maxAge: maxAgeMs,
    };
  }
}
