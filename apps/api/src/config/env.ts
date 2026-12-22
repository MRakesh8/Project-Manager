import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  DATABASE_URL: z.string().optional(),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  GOOGLE_REDIRECT_URI: z.string().url().optional(),
  SESSION_SECRET: z.string().min(32).default('dev-session-secret-replace-in-production-32chars'),
  ENCRYPTION_KEY: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/, 'ENCRYPTION_KEY must be a 64-character hex string')
    .default('0000000000000000000000000000000000000000000000000000000000000000'),
  FRONTEND_URL: z.string().url().default('http://localhost:3000'),
  API_BASE_URL: z.string().url().default('http://localhost:4000'),
  CORS_ORIGINS: z.string().default('http://localhost:3000'),
  REDIS_URL: z.string().optional(),
  DEV_INLINE_QUEUE: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  GITHUB_APP_ID: z.string().optional(),
  GITHUB_APP_SLUG: z.string().optional(),
  GITHUB_PRIVATE_KEY: z.string().optional(),
  GITHUB_WEBHOOK_SECRET: z.string().optional(),
  ALLOW_DEV_AUTH_BYPASS: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
});

export type ApiEnv = z.infer<typeof envSchema>;

export function loadEnv(source: Record<string, string | undefined> = process.env): ApiEnv {
  const parsed = envSchema.parse(source);

  if (parsed.NODE_ENV === 'production') {
    if (!parsed.DATABASE_URL) {
      throw new Error('DATABASE_URL is required in production');
    }
    if (!parsed.REDIS_URL) {
      throw new Error('REDIS_URL is required in production');
    }
    if (parsed.SESSION_SECRET.startsWith('dev-session-secret')) {
      throw new Error('SESSION_SECRET must be rotated in production');
    }
    if (parsed.ENCRYPTION_KEY === '0'.repeat(64)) {
      throw new Error('ENCRYPTION_KEY must be rotated in production');
    }
    if (parsed.ALLOW_DEV_AUTH_BYPASS) {
      throw new Error('ALLOW_DEV_AUTH_BYPASS must never be enabled in production');
    }
  }

  return parsed;
}
