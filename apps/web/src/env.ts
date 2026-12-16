import { createEnv } from '@t3-oss/env-core';
import { z } from 'zod';

/** Server-side settings of the page, checked when first read. */
export const env = createEnv({
  server: {
    /** The API as the page's server sees it, e.g. http://api:3000 in the cluster. */
    API_INTERNAL_URL: z.url().default('http://127.0.0.1:3100'),
    /** Where the browser loads modules from. Same origin by default. */
    MFE_URL: z
      .string()
      .regex(/^(https:\/\/[^\s'"]+|\/[^\s'"]*)\/$/)
      .default('/mfe/'),
    BUSINESS_SLUG: z
      .string()
      .regex(/^[a-z0-9-]{1,64}$/)
      .default('fala'),
    SENTRY_DSN: z.url().optional(),
  },
  runtimeEnv: process.env,
  emptyStringAsUndefined: true,
});
