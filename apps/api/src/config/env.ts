import { z } from 'zod';

const bool = (def: 'true' | 'false') =>
  z
    .enum(['true', 'false'])
    .default(def)
    .transform((v) => v === 'true');

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().default(3001),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
    WEB_ORIGIN: z.string().default('http://localhost:3000'),
    SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must be at least 32 characters'),
    GOOGLE_CLIENT_ID: z.string().optional(),
    GOOGLE_CLIENT_SECRET: z.string().optional(),
    GOOGLE_REDIRECT_URI: z.string().default('http://localhost:3001/api/v1/auth/google/callback'),
    ALLOWED_DOMAIN: z.string().optional(),
    ADMIN_EMAILS: z
      .string()
      .default('')
      .transform((v) =>
        v
          .split(',')
          .map((e) => e.trim().toLowerCase())
          .filter(Boolean),
      ),
    AUTH_DEV_LOGIN: bool('false'),
    JOBS_ENABLED: bool('true'),
    APP_TIMEZONE: z.string().default('Asia/Kolkata'),
    VAPID_PUBLIC_KEY: z.string().optional(),
    VAPID_PRIVATE_KEY: z.string().optional(),
    VAPID_SUBJECT: z.string().default('mailto:admin@example.com'),
  })
  .transform((e) => ({
    ...e,
    // Never allow the passwordless dev login in production.
    AUTH_DEV_LOGIN: e.AUTH_DEV_LOGIN && e.NODE_ENV !== 'production',
    ALLOWED_DOMAIN: e.ALLOWED_DOMAIN?.trim().toLowerCase() || undefined,
    GOOGLE_CLIENT_ID: e.GOOGLE_CLIENT_ID || undefined,
    GOOGLE_CLIENT_SECRET: e.GOOGLE_CLIENT_SECRET || undefined,
    VAPID_PUBLIC_KEY: e.VAPID_PUBLIC_KEY || undefined,
    VAPID_PRIVATE_KEY: e.VAPID_PRIVATE_KEY || undefined,
  }));

export type Env = z.output<typeof schema>;

export function loadEnv(raw: NodeJS.ProcessEnv = process.env): Env {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid environment configuration:\n${lines.join('\n')}`);
  }
  return parsed.data;
}

export const ENV = Symbol('ENV');
