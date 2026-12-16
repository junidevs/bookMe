import { createEnv } from '@t3-oss/env-core';
import * as z from 'zod';

const list = z
  .string()
  .optional()
  .transform((value) =>
    (value ?? '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
  );

export function loadEnv(source: Record<string, string | undefined> = process.env) {
  return createEnv({
    server: {
      NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
      HOST: z.string().default('0.0.0.0'),
      PORT: z.coerce.number().int().min(1).max(65535).default(3000),
      DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
      DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
      DATABASE_STATEMENT_TIMEOUT_MS: z.coerce.number().int().min(100).default(5000),
      /** Origin the browser sees, e.g. http://localhost:8080. Cookies and redirects use it. */
      PUBLIC_URL: z.url(),
      OIDC_ISSUER: z.url(),
      /** Where the API itself reaches the issuer, when that differs from what the browser sees. */
      OIDC_INTERNAL_URL: z.url().optional(),
      OIDC_CLIENT_ID: z.string().min(1),
      OIDC_CLIENT_SECRET: z.string().min(16),
      /** The signature the provider's ID tokens must have. */
      OIDC_ID_TOKEN_ALG: z
        .enum([
          'RS256',
          'RS384',
          'RS512',
          'PS256',
          'PS384',
          'PS512',
          'ES256',
          'ES384',
          'ES512',
          'EdDSA',
        ])
        .default('RS256'),
      /** Hash of session tokens in the database. Changing it signs everyone out. */
      SESSION_HASH_ALGORITHM: z
        .enum(['sha256', 'sha384', 'sha512', 'sha3-256', 'sha3-512'])
        .default('sha256'),
      SESSION_TTL_HOURS: z.coerce
        .number()
        .int()
        .min(1)
        .max(24 * 30)
        .default(12),
      /** Addresses or CIDR ranges of the ingress. Only they may set X-Forwarded-For. */
      TRUST_PROXY: list,
      RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).default(120),
      /** Bookings and sign-in, per address or account. */
      RATE_LIMIT_STRICT_PER_MINUTE: z.coerce.number().int().min(1).default(10),
      SENTRY_DSN: z.url().optional(),
      LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'silent']).default('info'),
    },
    runtimeEnv: source,
    emptyStringAsUndefined: true,
  });
}

export type Env = ReturnType<typeof loadEnv>;
export const ENV = Symbol('ENV');

/** Migrations and the seed need only the database. */
export function loadDatabaseEnv(source: Record<string, string | undefined> = process.env) {
  return createEnv({
    server: {
      DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
      DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(2),
      DATABASE_STATEMENT_TIMEOUT_MS: z.coerce.number().int().min(100).default(120_000),
      DEMO_OWNER_EMAIL: z.email().default('anna@studiofala.example'),
    },
    runtimeEnv: source,
    emptyStringAsUndefined: true,
  });
}
