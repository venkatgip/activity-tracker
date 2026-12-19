import { Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { CodeChallengeMethod, OAuth2Client } from 'google-auth-library';
import { randomBytes } from 'node:crypto';
import { ENV, type Env } from '../config/env.js';

export interface GoogleProfile {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string;
  picture?: string;
  hd?: string;
}

/** Google OIDC authorization-code flow with state + PKCE. */
@Injectable()
export class GoogleService {
  constructor(@Inject(ENV) private readonly env: Env) {}

  get configured(): boolean {
    return !!(this.env.GOOGLE_CLIENT_ID && this.env.GOOGLE_CLIENT_SECRET);
  }

  private client(): OAuth2Client {
    if (!this.configured) {
      throw new ServiceUnavailableException({
        code: 'GOOGLE_NOT_CONFIGURED',
        message: 'Google sign-in is not configured on this server',
      });
    }
    return new OAuth2Client({
      clientId: this.env.GOOGLE_CLIENT_ID,
      clientSecret: this.env.GOOGLE_CLIENT_SECRET,
      redirectUri: this.env.GOOGLE_REDIRECT_URI,
    });
  }

  async begin(): Promise<{ url: string; state: string; verifier: string }> {
    const client = this.client();
    const { codeVerifier, codeChallenge } = await client.generateCodeVerifierAsync();
    const state = randomBytes(24).toString('base64url');
    const url = client.generateAuthUrl({
      access_type: 'online',
      scope: ['openid', 'email', 'profile'],
      state,
      prompt: 'select_account',
      code_challenge: codeChallenge,
      code_challenge_method: CodeChallengeMethod.S256,
      ...(this.env.ALLOWED_DOMAIN ? { hd: this.env.ALLOWED_DOMAIN } : {}),
    });
    return { url, state, verifier: codeVerifier ?? '' };
  }

  async complete(code: string, verifier: string): Promise<GoogleProfile> {
    const client = this.client();
    const { tokens } = await client.getToken({ code, codeVerifier: verifier });
    if (!tokens.id_token) throw new Error('Google did not return an ID token');
    const ticket = await client.verifyIdToken({
      idToken: tokens.id_token,
      audience: this.env.GOOGLE_CLIENT_ID,
    });
    const p = ticket.getPayload();
    if (!p?.sub || !p.email) throw new Error('Google profile is missing required fields');
    return {
      sub: p.sub,
      email: p.email.toLowerCase(),
      emailVerified: p.email_verified === true,
      name: p.name ?? p.email,
      picture: p.picture,
      hd: p.hd?.toLowerCase(),
    };
  }
}
